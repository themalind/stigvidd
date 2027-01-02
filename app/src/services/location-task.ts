// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import AsyncStorage from "@react-native-async-storage/async-storage";
import { ActiveHike, LocationData, Segment } from "@/data/types";
import type { TrailEnd } from "@/utils/geo/trail-end";
import { recordedWalk, walkedDistance } from "@/utils/geo/recorded-walk";
import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { getDistance } from "geolib";
import { Platform } from "react-native";
import type { RecordingStopReason } from "./event-catalogue";
import { logger } from "./logger";
import { notifyTrailEnd } from "./trail-end-notification";
import { clearTrailGoal, readTrailEnd } from "./trail-goal";

export const LOCATION_TASK_NAME = "stigvidd-background-location";
export const HIKE_STORAGE_KEY = "@stigvidd_active_hike";
export const RECORDING_INFO_KEY = "@stigvidd_recording_info_dismissed";

// keep-comment: metres; also the GPS distanceInterval
export const MIN_DISTANCE = 3;
// keep-comment: metres; a bigger jump without a usable time delta is a teleport
const MAX_DISTANCE = 100;
// A dropped fix becomes a straight chord on the map, across a lake where the path keep-comment: why the gate is loose
// bends round one (#239), so the gate only rejects fixes worse than that chord. keep-comment: why the gate is loose
const MAX_ACCURACY = Platform.OS === "ios" ? 40 : 30;
// keep-comment: after a stall, so a bad stretch costs detail rather than becoming a chord
const MAX_ACCURACY_STALLED = 40;
export const ACCURACY_STALL_MS = 12_000;
// Computed from the last accepted point: Android reports 0 for much of a walk. keep-comment: hidden platform trap
const MOVING_SPEED = 0.5;
// keep-comment: m/s; 36 km/h clears hiking, running and cycling but catches teleport spikes
const MAX_SPEED = 10;
// keep-comment: tighter within BURST_WINDOW seconds, where drift outruns the allowance for suspension gaps
const MAX_SPEED_BURST = 7;
const BURST_WINDOW = 5;
// keep-comment: ms; older than the recording start is Core Location's cached fix from an earlier session
export const MAX_FIX_AGE = 15_000;
// keep-comment: a segment's first point waits WARMUP_MS for this accuracy, since all later points measure from it
const ANCHOR_ACCURACY = 20;
export const WARMUP_MS = 15_000;

// keep-comment: metres; a shorter segment is noise and is discarded
export const MIN_SEGMENT_DISTANCE = 10;
// keep-comment: a segment cut at a trail's end is kept however short, since it counted towards the trail; one point is no line
const MIN_CUT_DISTANCE = 1;
// keep-comment: no accepted point this long means a forgotten recording, ended at the last movement
export const INACTIVITY_TIMEOUT = 60 * 60 * 1000;
// keep-comment: a hard cap, even while points keep arriving
export const MAX_DURATION = 12 * 60 * 60 * 1000;
// keep-comment: bump when the auto-stop rules change, so the info dialog shows again
export const RECORDING_INFO_VERSION = 2;

export type FilterStats = {
  accepted: number;
  rejected: Partial<Record<RejectReason, number>>;
  accuracyBuckets: Partial<Record<AccuracyBucket, number>>;
  longestGapMs: number;
  // Between fixes the OS delivered, accepted or not: a long one means the OS stopped sending GPS. keep-comment: tells OS throttling from filtering
  longestFixGapMs?: number;
  lastFixAt?: number;
  longestStepM: number;
  // keep-comment: accepted steps shorter than the accuracy while the phone reported standing still (Android)
  reportedStillButMoving: number;
};

type AccuracyBucket = "le10" | "le20" | "le30" | "le40" | "over40" | "none";

export type StoredHikeState = {
  isTracking: boolean;
  hike: ActiveHike;
  currentSegment: Segment | null;
  // The open segment's, kept in storage because the Android task can run in its own JS runtime. keep-comment: why not module state
  filterStats?: FilterStats;
};

export const defaultHikeState: StoredHikeState = {
  isTracking: false,
  hike: { segments: [], totalDistance: 0, totalTime: 0 },
  currentSegment: null,
};

export const CORRUPT_HIKE_STORAGE_KEY = `${HIKE_STORAGE_KEY}_corrupt`;

// A default on a failed read would be written over the recording by mutateHikeState. keep-comment: hidden data-loss trap
export async function readHikeState(): Promise<StoredHikeState> {
  let stored: string | null;
  try {
    stored = await AsyncStorage.getItem(HIKE_STORAGE_KEY);
  } catch (error) {
    logger.error("Reading the stored hike failed", { errorMessage: String(error) });
    throw error;
  }
  if (!stored) return defaultHikeState;
  try {
    return JSON.parse(stored) as StoredHikeState;
  } catch (error) {
    logger.error("Stored hike is corrupt; set aside", { errorMessage: String(error), length: stored.length });
    try {
      await AsyncStorage.setItem(CORRUPT_HIKE_STORAGE_KEY, stored);
    } catch {
      return defaultHikeState;
    }
    return defaultHikeState;
  }
}

const hikeStateListeners = new Set<() => void>();

export function onHikeStateChange(listener: () => void): () => void {
  hikeStateListeners.add(listener);
  return () => {
    hikeStateListeners.delete(listener);
  };
}

function notifyHikeStateChange(): void {
  hikeStateListeners.forEach((listener) => listener());
}

export async function writeHikeState(state: StoredHikeState): Promise<void> {
  await AsyncStorage.setItem(HIKE_STORAGE_KEY, JSON.stringify(state));
}

// keep-comment: the task and the UI share one record; unlocked, a late batch writes back after a
// keep-comment: pause, resurrecting the recording or counting distance twice
let hikeStateLock: Promise<unknown> = Promise.resolve();

function withHikeStateLock<T>(fn: () => Promise<T>): Promise<T> {
  const result = hikeStateLock.then(() => fn());
  // keep-comment: survives a rejection, so one failure cannot wedge the lock
  hikeStateLock = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}

// keep-comment: a mutator returning null writes nothing; it holds the lock, so calling mutateHikeState inside it would hang
export async function mutateHikeState(
  mutator: (state: StoredHikeState) => StoredHikeState | null | Promise<StoredHikeState | null>,
): Promise<StoredHikeState> {
  return withHikeStateLock(async () => {
    const current = await readHikeState();
    const next = await mutator(current);
    if (next) await writeHikeState(next);
    // keep-comment: only on start, pause, resume, an automatic save and a closed celebration, not on each GPS batch
    if (
      next &&
      (next.isTracking !== current.isTracking ||
        next.hike.trailEnd !== current.hike.trailEnd ||
        next.hike.autoSave !== current.hike.autoSave)
    )
      notifyHikeStateChange();
    return next ?? current;
  });
}

// keep-comment: the user has trimmed or discarded the walk, so the whole of it must not save itself if that fails
export async function stopAutoSave(): Promise<void> {
  try {
    await mutateHikeState((state) =>
      state.hike.autoSave === "waiting" ? { ...state, hike: { ...state.hike, autoSave: undefined } } : null,
    );
  } catch (error) {
    logger.error("Stopping the automatic save failed", { errorMessage: String(error) });
  }
}

// keep-comment: the trail first, so a failure leaves the hike to be cleared again
async function removeHikeState(): Promise<void> {
  await clearTrailGoal();
  await AsyncStorage.removeItem(HIKE_STORAGE_KEY);
}

export async function clearHikeState(): Promise<void> {
  await withHikeStateLock(removeHikeState);
  notifyHikeStateChange();
}

// keep-comment: a save can land after the walk has gone on or another recording has started, and then there is more to save
export function isUnchangedSince(saved: ActiveHike, { isTracking, hike }: StoredHikeState): boolean {
  return (
    !isTracking &&
    hike.segments.length === saved.segments.length &&
    hike.segments[0]?.startTime === saved.segments[0]?.startTime
  );
}

export async function clearSavedHike(saved: ActiveHike): Promise<void> {
  try {
    await withHikeStateLock(async () => {
      if (!isUnchangedSince(saved, await readHikeState())) return;
      await removeHikeState();
      notifyHikeStateChange();
    });
  } catch (error) {
    logger.error("Clearing the saved hike failed", { errorMessage: String(error) });
  }
}

export async function shouldShowRecordingInfo(): Promise<boolean> {
  try {
    const stored = await AsyncStorage.getItem(RECORDING_INFO_KEY);
    if (!stored) return true;
    return Number.parseInt(stored, 10) < RECORDING_INFO_VERSION;
  } catch {
    return true;
  }
}

export async function dismissRecordingInfo(): Promise<void> {
  await AsyncStorage.setItem(RECORDING_INFO_KEY, String(RECORDING_INFO_VERSION));
}

// keep-comment: the open segment's first points only; the others are kept beside, and their distance taken off
function cutSegment(state: StoredHikeState, points: number): StoredHikeState {
  const { currentSegment, hike } = state;
  if (!currentSegment || points >= currentSegment.coordinates.length) return state;

  const coordinates = currentSegment.coordinates.slice(0, points);
  const distance = walkedDistance(coordinates);
  // keep-comment: from the cut's own point, so the two make one line again
  const rest = currentSegment.coordinates.slice(points - 1);
  const cutOff: Segment = {
    coordinates: rest,
    distance: walkedDistance(rest),
    startTime: rest[0]?.timeStamp ?? currentSegment.startTime,
    endTime: rest.at(-1)?.timeStamp ?? currentSegment.startTime,
  };
  return {
    ...state,
    currentSegment: { ...currentSegment, coordinates, distance },
    hike: { ...hike, cutOff, totalDistance: Math.max(0, hike.totalDistance - currentSegment.distance + distance) },
  };
}

// keep-comment: ends at the last GPS point, so idle time never counts; a too-short segment rolls back its distance
export function finalizeActiveSegment(
  state: StoredHikeState,
  reason: RecordingStopReason,
  minDistance = MIN_SEGMENT_DISTANCE,
): StoredHikeState {
  const seg = state.currentSegment;
  if (!seg) return { isTracking: false, hike: state.hike, currentSegment: null };

  logSegmentEnded(state, reason);

  const lastMovementTime = seg.coordinates.at(-1)?.timeStamp ?? seg.startTime;
  const endTime = Math.min(lastMovementTime, seg.startTime + MAX_DURATION);
  const segmentDuration = Math.max(0, endTime - seg.startTime);

  const hike =
    seg.distance >= minDistance
      ? {
          ...state.hike,
          segments: [...state.hike.segments, { ...seg, endTime }],
          totalTime: state.hike.totalTime + segmentDuration,
        }
      : {
          ...state.hike,
          totalDistance: Math.max(0, state.hike.totalDistance - seg.distance),
        };

  return { isTracking: false, hike, currentSegment: null };
}

export function logSegmentEnded(state: StoredHikeState, reason: RecordingStopReason, now: number = Date.now()): void {
  const seg = state.currentSegment;
  if (!seg) return;

  const stats = state.filterStats ?? emptyFilterStats();
  const received = stats.accepted + Object.values(stats.rejected).reduce((sum: number, n) => sum + n, 0);
  const durationMinutes = Math.max(0, now - seg.startTime) / 60_000;

  logger.info("Hike recording segment ended", {
    reason,
    segmentIndex: state.hike.segments.length,
    durationSeconds: Math.round(durationMinutes * 60),
    points: seg.coordinates.length,
    segmentMetres: Math.round(seg.distance),
    fixesReceived: received,
    fixesPerMinute: durationMinutes > 0 ? Math.round((received / durationMinutes) * 10) / 10 : 0,
    accepted: stats.accepted,
    ...prefixed("rejected_", stats.rejected),
    ...prefixed("accuracy_", stats.accuracyBuckets),
    longestGapMs: stats.longestGapMs,
    longestFixGapMs: stats.longestFixGapMs ?? 0,
    msSinceLastFix: stats.lastFixAt === undefined ? null : now - stats.lastFixAt,
    longestStepM: Math.round(stats.longestStepM),
    reportedStillButMoving: stats.reportedStillButMoving,
  });
}

function prefixed(prefix: string, counts: Partial<Record<string, number>>): Record<string, number> {
  return Object.fromEntries(Object.entries(counts).map(([key, count]) => [`${prefix}${key}`, count ?? 0]));
}

const emptyFilterStats = (): FilterStats => ({
  accepted: 0,
  rejected: {},
  accuracyBuckets: {},
  longestGapMs: 0,
  longestStepM: 0,
  reportedStillButMoving: 0,
});

function accuracyBucket(accuracy: number | null | undefined): AccuracyBucket {
  if (!accuracy || accuracy < 0) return "none";
  if (accuracy <= 10) return "le10";
  if (accuracy <= 20) return "le20";
  if (accuracy <= 30) return "le30";
  if (accuracy <= 40) return "le40";
  return "over40";
}

function recordFix(
  stats: FilterStats,
  fix: RawFix,
  lastPoint: LocationData | undefined,
  decision: PointDecision,
  segmentStart: number,
): FilterStats {
  const bucket = accuracyBucket(fix.accuracy);
  const fixGapMs = Math.max(0, fix.timestamp - (stats.lastFixAt ?? segmentStart));
  const next: FilterStats = {
    ...stats,
    rejected: { ...stats.rejected },
    accuracyBuckets: { ...stats.accuracyBuckets, [bucket]: (stats.accuracyBuckets[bucket] ?? 0) + 1 },
    longestFixGapMs: Math.max(stats.longestFixGapMs ?? 0, fixGapMs),
    lastFixAt: Math.max(stats.lastFixAt ?? 0, fix.timestamp),
  };

  if (!decision.accept) {
    const reason = decision.reason ?? "noise";
    next.rejected[reason] = (next.rejected[reason] ?? 0) + 1;
    return next;
  }

  next.accepted += 1;
  if (!lastPoint) return next;

  next.longestGapMs = Math.max(next.longestGapMs, fix.timestamp - lastPoint.timeStamp);
  next.longestStepM = Math.max(next.longestStepM, decision.distance);
  const reportedStill = (fix.speed ?? 0) <= MOVING_SPEED;
  if (Platform.OS === "android" && reportedStill && decision.distance < (fix.accuracy ?? 0)) {
    next.reportedStillButMoving += 1;
  }
  return next;
}

// keep-comment: once per walk, so whoever walks on after the end is not stopped there again
async function readEndAhead({ trail, trailEnd }: ActiveHike): Promise<TrailEnd | null> {
  return trail && !trailEnd ? readTrailEnd(trail.identifier) : null;
}

export async function maybeFinalizeStaleHike(state: StoredHikeState, now: number): Promise<StoredHikeState | null> {
  if (!state.isTracking || !state.currentSegment) return null;

  const seg = state.currentSegment;
  const lastMovementTime = seg.coordinates.at(-1)?.timeStamp ?? seg.startTime;
  const isInactive = now - lastMovementTime > INACTIVITY_TIMEOUT;
  const isOverCap = now - seg.startTime > MAX_DURATION;
  if (!isInactive && !isOverCap) return null;

  const reason = isOverCap ? "max_duration" : "inactivity";
  // keep-comment: a trail walk saves itself up to where it left the trail, or the way home would be saved with it
  const end = await readEndAhead(state.hike);
  const onTrail = cutSegment(state, end?.pointsOnTrail(seg.coordinates.map(({ data }) => data)) ?? 0);
  // keep-comment: without a known trail there, the user saves it, and can trim it first
  if (!end || (onTrail.currentSegment?.distance ?? 0) < MIN_SEGMENT_DISTANCE)
    return finalizeActiveSegment(state, reason);

  const ended = finalizeActiveSegment(onTrail, reason);
  return { ...ended, hike: { ...ended.hike, autoSave: "waiting" } };
}

export const RESTART_GRACE = 10 * 60 * 1000;

export async function hasHikeInProgress(): Promise<boolean> {
  const state = await readHikeState();
  return state.isTracking || state.currentSegment !== null || state.hike.segments.length > 0;
}

// True when a running task wrote recently: Android restarts the task with the process, so it kept recording. keep-comment: why a new process is not always a dead engine
export function survivedRestart(state: StoredHikeState, taskRunning: boolean, now: number): boolean {
  if (!taskRunning || !state.isTracking || !state.currentSegment) return false;
  const seg = state.currentSegment;
  const lastActivity = seg.coordinates.at(-1)?.timeStamp ?? seg.startTime;
  return now - lastActivity <= RESTART_GRACE;
}

export type RejectReason = "stale" | "accuracy" | "warmup" | "speed" | "teleport" | "noise";

export type PointDecision = { accept: boolean; distance: number; reason?: RejectReason };

export type PointContext = {
  trackStartedAt?: number;
};

const reject = (reason: RejectReason): PointDecision => ({ accept: false, distance: 0, reason });

// keep-comment: shared by the task and the live watcher, so both filter alike
export function evaluatePoint(
  lastPoint: LocationData | undefined,
  candidate: LocationData,
  accuracy: number | null | undefined,
  context: PointContext = {},
): PointDecision {
  const { trackStartedAt } = context;

  if (trackStartedAt !== undefined && trackStartedAt - candidate.timeStamp > MAX_FIX_AGE) {
    return reject("stale");
  }

  const stalledSince = lastPoint?.timeStamp ?? trackStartedAt ?? candidate.timeStamp;
  const maxAccuracy = candidate.timeStamp - stalledSince > ACCURACY_STALL_MS ? MAX_ACCURACY_STALLED : MAX_ACCURACY;

  // keep-comment: iOS reports a negative accuracy when it has none, and that fix is unusable
  if (!accuracy || accuracy < 0 || accuracy > maxAccuracy) return reject("accuracy");

  if (!lastPoint) {
    const warmingUp = trackStartedAt !== undefined && candidate.timeStamp - trackStartedAt < WARMUP_MS;
    if (warmingUp && accuracy > ANCHOR_ACCURACY) return reject("warmup");
    return { accept: true, distance: 0 };
  }

  const distance = getDistance(lastPoint.data, candidate.data);

  const dtSeconds = (candidate.timeStamp - lastPoint.timeStamp) / 1000;
  if (dtSeconds > 0) {
    // keep-comment: speed, not distance: a jump across a suspension gap is real ground, the same jump in seconds a glitch
    const maxSpeed = dtSeconds <= BURST_WINDOW ? MAX_SPEED_BURST : MAX_SPEED;
    if (distance / dtSeconds > maxSpeed) return reject("speed");
  } else if (distance > MAX_DISTANCE) {
    return reject("teleport");
  }

  // keep-comment: a still phone wanders within its accuracy radius, so a move must clear it or drift becomes distance
  // keep-comment: moving fixes share most of their error, so half the radius; the full radius while standing still
  // keep-comment: measured from the last accepted point, drift over a pause stays under MOVING_SPEED; iOS always halves
  const travelling = Platform.OS === "ios" || (dtSeconds > 0 && distance / dtSeconds > MOVING_SPEED);
  const noiseFloor = travelling ? accuracy / 2 : accuracy;
  const minStep = Math.max(MIN_DISTANCE, noiseFloor);
  if (distance < minStep) return reject("noise");

  return { accept: true, distance };
}

// keep-comment: accuracy in metres, timestamp in epoch ms
export type RawFix = {
  latitude: number;
  longitude: number;
  accuracy: number | null | undefined;
  timestamp: number;
  speed?: number | null;
};

// keep-comment: the one write path for the Android task and the iOS drain, so both platforms behave alike
// keep-comment: with isRecording false the caller stops its GPS, also when an earlier stop failed and it still sends
export async function ingestFixes(fixes: RawFix[]): Promise<{ isRecording: boolean }> {
  const trailEnded: { name?: string } = {};

  const stored = await mutateHikeState(async (state) => {
    if (!state.isTracking || !state.currentSegment) return null;

    let currentSegment = state.currentSegment;
    let totalDistance = state.hike.totalDistance;
    let filterStats = state.filterStats ?? emptyFilterStats();

    const { trail } = state.hike;
    const end = await readEndAhead(state.hike);
    const walk = end ? recordedWalk(state.hike, currentSegment) : [];
    let accuracy: number | undefined;
    let latestFixAt = fixes[0]?.timestamp ?? Date.now();
    const pointsToEnd = () =>
      end !== null && currentSegment.distance >= MIN_SEGMENT_DISTANCE ? end.pointsToEnd(walk, accuracy) : null;

    // keep-comment: asked before each fix, so a late batch ends at the trail and not on the way home, and a trail that loads after the arrival ends too
    for (const fix of fixes) {
      if (pointsToEnd() !== null) break;
      const newPoint: LocationData = {
        data: { latitude: fix.latitude, longitude: fix.longitude },
        timeStamp: fix.timestamp,
      };

      const lastPoint = currentSegment.coordinates.at(-1);
      const decision = evaluatePoint(lastPoint, newPoint, fix.accuracy, {
        trackStartedAt: currentSegment.startTime,
      });
      filterStats = recordFix(filterStats, fix, lastPoint, decision, currentSegment.startTime);
      const { accept, distance, reason } = decision;
      // keep-comment: a fix dropped for standing still can still tell how well the phone knows where it is
      if (accept || reason === "noise") {
        accuracy = fix.accuracy ?? undefined;
        latestFixAt = fix.timestamp;
      }
      if (!accept) {
        continue;
      }

      currentSegment = {
        ...currentSegment,
        coordinates: [...currentSegment.coordinates, newPoint],
        distance: currentSegment.distance + distance,
      };

      totalDistance += distance;

      walk.at(-1)?.push(newPoint.data);
    }

    const updated: StoredHikeState = {
      ...state,
      currentSegment,
      hike: { ...state.hike, totalDistance },
      filterStats,
    };

    // keep-comment: the caller stops the source, after the lock releases
    const points = pointsToEnd();
    if (trail && points !== null) {
      trailEnded.name = trail.name;
      // keep-comment: logged as any other stop: "finished a trail" with the distance would tell which trail
      const ended = finalizeActiveSegment(cutSegment(updated, points), "user", MIN_CUT_DISTANCE);
      return { ...ended, hike: { ...ended.hike, trailEnd: "reached", trailEndedAt: latestFixAt, autoSave: "waiting" } };
    }
    return (await maybeFinalizeStaleHike(updated, Date.now())) ?? updated;
  });

  if (trailEnded.name !== undefined) await notifyTrailEnd(trailEnded.name);

  return { isRecording: stored.isTracking && stored.currentSegment !== null };
}

// keep-comment: native code fills this, so a wake-up can arrive without data or locations
type LocationTaskData =
  | {
      locations?: Location.LocationObject[];
    }
  | undefined;

TaskManager.defineTask(
  LOCATION_TASK_NAME,
  async ({ data, error }: TaskManager.TaskManagerTaskBody<LocationTaskData>) => {
    if (error) {
      // keep-comment: never log positions here, only the error
      logger.error("Background location task error", { errorMessage: error.message });
      return;
    }

    const locations = data?.locations;
    if (!locations?.length) return;

    try {
      const fixes: RawFix[] = locations.map((location) => ({
        latitude: location.coords.latitude,
        longitude: location.coords.longitude,
        accuracy: location.coords.accuracy,
        timestamp: location.timestamp,
        speed: location.coords.speed,
      }));

      const { isRecording } = await ingestFixes(fixes);

      // keep-comment: safe now: the finalized state is stored, so a batch in flight no-ops
      if (!isRecording) {
        const isRunning = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME);
        if (isRunning) await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME);
      }
    } catch (e) {
      logger.error("Background location processing error", { errorMessage: String(e) });
    }
  },
);
