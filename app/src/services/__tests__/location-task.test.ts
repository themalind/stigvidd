// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { defined } from "@/test/defined";
import { RYA } from "@/test/fixtures/trail";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { LocationData } from "@/data/types";
import * as Location from "expo-location";
import { getDistance } from "geolib";
import {
  ACCURACY_STALL_MS,
  clearHikeState,
  CORRUPT_HIKE_STORAGE_KEY,
  HIKE_STORAGE_KEY,
  INACTIVITY_TIMEOUT,
  MAX_DURATION,
  MAX_FIX_AGE,
  MIN_SEGMENT_DISTANCE,
  RawFix,
  RejectReason,
  StoredHikeState,
  WARMUP_MS,
  defaultHikeState,
  evaluatePoint,
  finalizeActiveSegment,
  ingestFixes,
  hasHikeInProgress,
  maybeFinalizeStaleHike,
  mutateHikeState,
  onHikeStateChange,
  readHikeState,
  RESTART_GRACE,
  survivedRestart,
} from "../location-task";
import { logger } from "../logger";

// Capture the background task callback when the module registers it
let locationTaskCallback: (body: { data: unknown; error: unknown }) => Promise<void>;

jest.mock("expo-task-manager", () => ({
  defineTask: jest.fn((_name: string, callback: typeof locationTaskCallback) => {
    locationTaskCallback = callback;
  }),
}));

jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
  removeItem: jest.fn(),
}));

jest.mock("expo-location", () => ({
  hasStartedLocationUpdatesAsync: jest.fn().mockResolvedValue(false),
  stopLocationUpdatesAsync: jest.fn().mockResolvedValue(undefined),
}));

// keep-comment: its library needs a native module that the re-required react-native below has none of
jest.mock("../trail-end-notification");

jest.mock("geolib", () => ({
  getDistance: jest.fn(),
}));

const mockGetItem = jest.mocked(AsyncStorage.getItem);
const mockSetItem = jest.mocked(AsyncStorage.setItem);
const mockGetDistance = jest.mocked(getDistance);
const mockHasStarted = jest.mocked(Location.hasStartedLocationUpdatesAsync);
const mockStopUpdates = jest.mocked(Location.stopLocationUpdatesAsync);

// keep-comment: the timestamps below sit near it, so a segment is stale only when a test moves the clock
const NOW = 1_000_000;

const rejected = (reason: RejectReason) => ({ accept: false, distance: 0, reason });

// Builds a minimal expo-location LocationObject
function makeLocation(lat: number, lng: number, accuracy: number | null, timestamp = NOW, speed: number | null = null) {
  return {
    coords: {
      latitude: lat,
      longitude: lng,
      accuracy,
      altitude: null,
      altitudeAccuracy: null,
      heading: null,
      speed,
    },
    timestamp,
    mocked: false,
  };
}

const baseSegment = {
  coordinates: [],
  distance: 0,
  startTime: NOW - 1000,
};

const activeState: StoredHikeState = {
  isTracking: true,
  hike: { segments: [], totalDistance: 0, totalTime: 0 },
  currentSegment: baseSegment,
};

function writtenState() {
  return JSON.parse(defined(mockSetItem.mock.calls[0], "a stored hike")[1]);
}

describe("readHikeState", () => {
  it("returns defaultHikeState when nothing is stored", async () => {
    mockGetItem.mockResolvedValue(null);

    const result = await readHikeState();

    expect(result).toEqual(defaultHikeState);
  });

  it("returns parsed state when valid JSON is stored", async () => {
    mockGetItem.mockResolvedValue(JSON.stringify(activeState));

    const result = await readHikeState();

    expect(result).toEqual(activeState);
  });

  it("returns defaultHikeState when stored JSON is corrupt, and sets the value aside", async () => {
    mockGetItem.mockResolvedValue("{ invalid json }}}");

    const result = await readHikeState();

    expect(result).toEqual(defaultHikeState);
    expect(mockSetItem).toHaveBeenCalledWith(CORRUPT_HIKE_STORAGE_KEY, "{ invalid json }}}");
  });

  it("rethrows a failed read, so a mutation leaves the stored hike untouched", async () => {
    mockGetItem.mockRejectedValue(new Error("database or disk is full"));

    await expect(readHikeState()).rejects.toThrow("database or disk is full");
    await expect(mutateHikeState((state) => ({ ...state, isTracking: true }))).rejects.toThrow(
      "database or disk is full",
    );
    expect(mockSetItem).not.toHaveBeenCalled();
  });
});

describe("location background task", () => {
  // keep-comment: kept here, since a test below that reloads the module registers its own copy
  const runTask = locationTaskCallback;

  beforeEach(() => {
    // Pin the clock near the synthetic timestamps so segments aren't seen as stale.
    jest.spyOn(Date, "now").mockReturnValue(NOW);
    // Default: valid active state in storage
    mockGetItem.mockResolvedValue(JSON.stringify(activeState));
    mockSetItem.mockResolvedValue(undefined);
  });

  afterAll(() => jest.restoreAllMocks());

  it("logs a task error and leaves the stored hike alone", async () => {
    const error = jest.spyOn(logger, "error").mockImplementation(() => undefined);

    await runTask({ data: { locations: [] }, error: { message: "GPS failure" } });

    expect(error).toHaveBeenCalledWith("Background location task error", { errorMessage: "GPS failure" });
    error.mockRestore();
    expect(mockGetItem).not.toHaveBeenCalled();
    expect(mockSetItem).not.toHaveBeenCalled();
  });

  it("does nothing when the locations array is empty", async () => {
    await runTask({ data: { locations: [] }, error: null });

    expect(mockSetItem).not.toHaveBeenCalled();
  });

  it("skips a native wake-up that carries no locations at all", async () => {
    await expect(runTask({ data: {}, error: null })).resolves.toBeUndefined();
    await expect(runTask({ data: undefined, error: null })).resolves.toBeUndefined();

    expect(mockSetItem).not.toHaveBeenCalled();
  });

  it("does nothing when isTracking is false", async () => {
    const pausedState: StoredHikeState = { ...activeState, isTracking: false };
    mockGetItem.mockResolvedValue(JSON.stringify(pausedState));

    await runTask({ data: { locations: [makeLocation(57.7, 11.97, 10)] }, error: null });

    expect(mockSetItem).not.toHaveBeenCalled();
  });

  it("does nothing when currentSegment is null", async () => {
    const noSegmentState: StoredHikeState = { ...activeState, currentSegment: null };
    mockGetItem.mockResolvedValue(JSON.stringify(noSegmentState));

    await runTask({ data: { locations: [makeLocation(57.7, 11.97, 10)] }, error: null });

    expect(mockSetItem).not.toHaveBeenCalled();
  });

  it("discards a location whose accuracy is worse than 40m", async () => {
    await runTask({
      data: { locations: [makeLocation(57.7, 11.97, 45)] },
      error: null,
    });

    // State is read but no valid point was added — write still happens with unchanged segment
    const written = writtenState();
    expect(written.currentSegment.coordinates).toHaveLength(0);
  });

  it("discards a location with null accuracy", async () => {
    await runTask({
      data: { locations: [makeLocation(57.7, 11.97, null)] },
      error: null,
    });

    const written = writtenState();
    expect(written.currentSegment.coordinates).toHaveLength(0);
  });

  it("accepts the first point in a segment (no previous point) with 0 distance added", async () => {
    await runTask({
      data: { locations: [makeLocation(57.7, 11.97, 10)] },
      error: null,
    });

    const written = writtenState();
    expect(written.currentSegment.coordinates).toHaveLength(1);
    expect(written.hike.totalDistance).toBe(0);
  });

  it("discards a point that is too close to the previous point (< 3m)", async () => {
    const stateWithPoint: StoredHikeState = {
      ...activeState,
      currentSegment: {
        ...baseSegment,
        coordinates: [{ data: { latitude: 57.7, longitude: 11.97 }, timeStamp: NOW - 100 }],
      },
    };
    mockGetItem.mockResolvedValue(JSON.stringify(stateWithPoint));
    mockGetDistance.mockReturnValue(2); // 2m — below MIN_DISTANCE of 3m

    await runTask({
      data: { locations: [makeLocation(57.70001, 11.97, 10, NOW + 3000)] },
      error: null,
    });

    const written = writtenState();
    expect(written.currentSegment.coordinates).toHaveLength(1); // original point unchanged
    expect(written.hike.totalDistance).toBe(0);
  });

  it("accepts a far point after a suspension gap (large distance, plausible speed) so the track re-anchors", async () => {
    const stateWithPoint: StoredHikeState = {
      ...activeState,
      currentSegment: {
        ...baseSegment,
        startTime: NOW - 121000,
        coordinates: [{ data: { latitude: 57.7, longitude: 11.97 }, timeStamp: NOW - 120000 }],
      },
    };
    mockGetItem.mockResolvedValue(JSON.stringify(stateWithPoint));
    // keep-comment: 170 m in 120 s is walking pace, over a gap where the app was suspended
    mockGetDistance.mockReturnValue(170);

    await runTask({
      data: { locations: [makeLocation(57.702, 11.97, 10, NOW)] },
      error: null,
    });

    const written = writtenState();
    expect(written.currentSegment.coordinates).toHaveLength(2);
    expect(written.hike.totalDistance).toBe(170);
  });

  it("rejects a far point when timestamps are non-increasing (teleport with no usable time delta)", async () => {
    const stateWithPoint: StoredHikeState = {
      ...activeState,
      currentSegment: {
        ...baseSegment,
        coordinates: [{ data: { latitude: 57.7, longitude: 11.97 }, timeStamp: NOW }],
      },
    };
    mockGetItem.mockResolvedValue(JSON.stringify(stateWithPoint));
    mockGetDistance.mockReturnValue(150); // 150m — above MAX_DISTANCE of 100m

    // Same timestamp ⇒ dt = 0, so the speed check cannot apply and the absolute distance cap catches it.
    await runTask({
      data: { locations: [makeLocation(57.702, 11.97, 10, NOW)] },
      error: null,
    });

    const written = writtenState();
    expect(written.currentSegment.coordinates).toHaveLength(1);
    expect(written.hike.totalDistance).toBe(0);
  });

  it("rejects a point implying an impossible speed even when under the distance cap", async () => {
    const stateWithPoint: StoredHikeState = {
      ...activeState,
      currentSegment: {
        ...baseSegment,
        coordinates: [{ data: { latitude: 57.7, longitude: 11.97 }, timeStamp: NOW - 1000 }],
      },
    };
    mockGetItem.mockResolvedValue(JSON.stringify(stateWithPoint));
    // 80m (< 100m cap) but only 1s elapsed ⇒ 80 m/s: a GPS teleport, not travel.
    mockGetDistance.mockReturnValue(80);

    await runTask({
      data: { locations: [makeLocation(57.7007, 11.97, 10, NOW)] },
      error: null,
    });

    const written = writtenState();
    expect(written.currentSegment.coordinates).toHaveLength(1); // unchanged
    expect(written.hike.totalDistance).toBe(0);
  });

  it("rejects a move that stays within the fix's accuracy radius (stationary drift)", async () => {
    const stateWithPoint: StoredHikeState = {
      ...activeState,
      currentSegment: {
        ...baseSegment,
        coordinates: [{ data: { latitude: 57.7, longitude: 11.97 }, timeStamp: NOW - 100 }],
      },
    };
    mockGetItem.mockResolvedValue(JSON.stringify(stateWithPoint));
    // An 8 m hop at 20 m accuracy is inside the iOS noise envelope (half the radius), so it is rejected.
    mockGetDistance.mockReturnValue(8);

    await runTask({
      data: { locations: [makeLocation(57.70007, 11.97, 20, NOW + 3000)] },
      error: null,
    });

    const written = writtenState();
    expect(written.currentSegment.coordinates).toHaveLength(1); // unchanged
    expect(written.hike.totalDistance).toBe(0);
  });

  it("accepts a valid point and accumulates the distance", async () => {
    const stateWithPoint: StoredHikeState = {
      ...activeState,
      currentSegment: {
        ...baseSegment,
        coordinates: [{ data: { latitude: 57.7, longitude: 11.97 }, timeStamp: NOW - 100 }],
      },
    };
    mockGetItem.mockResolvedValue(JSON.stringify(stateWithPoint));
    mockGetDistance.mockReturnValue(50); // valid: between 3m and 100m

    // 50m over 6s = ~8 m/s — under the speed cap.
    await runTask({
      data: { locations: [makeLocation(57.7005, 11.97, 10, NOW + 6000)] },
      error: null,
    });

    const written = writtenState();
    expect(written.currentSegment.coordinates).toHaveLength(2);
    expect(written.currentSegment.distance).toBe(50);
    expect(written.hike.totalDistance).toBe(50);
  });

  it("processes a batch of locations and applies filters to each independently", async () => {
    // Distances returned per call: valid (50m), too close (1m), valid (30m)
    mockGetDistance.mockReturnValueOnce(50).mockReturnValueOnce(1).mockReturnValueOnce(30);

    const stateWithPoint: StoredHikeState = {
      ...activeState,
      currentSegment: {
        ...baseSegment,
        coordinates: [{ data: { latitude: 57.7, longitude: 11.97 }, timeStamp: NOW - 100 }],
      },
    };
    mockGetItem.mockResolvedValue(JSON.stringify(stateWithPoint));

    // Gaps large enough to keep the accepted hops under the speed cap: 50 m/~8 s and 30 m/5 s.
    await runTask({
      data: {
        locations: [
          makeLocation(57.7005, 11.97, 10, NOW + 8000),
          makeLocation(57.70051, 11.97, 10, NOW + 9000),
          makeLocation(57.701, 11.97, 10, NOW + 13000),
        ],
      },
      error: null,
    });

    const written = writtenState();
    // 1 original + 2 accepted (the 1m point is skipped)
    expect(written.currentSegment.coordinates).toHaveLength(3);
    expect(written.hike.totalDistance).toBe(80); // 50 + 30
  });

  it("writes to AsyncStorage only once per batch regardless of how many locations are processed", async () => {
    await runTask({
      data: {
        locations: [
          makeLocation(57.7, 11.97, 10, NOW + 1),
          makeLocation(57.7001, 11.97, 10, NOW + 2),
          makeLocation(57.7002, 11.97, 10, NOW + 3),
        ],
      },
      error: null,
    });

    expect(mockSetItem).toHaveBeenCalledTimes(1);
    expect(mockSetItem).toHaveBeenCalledWith(HIKE_STORAGE_KEY, expect.any(String));
  });

  it("auto-stops and finalizes when the session has gone inactive", async () => {
    const stateWithPoint: StoredHikeState = {
      ...activeState,
      currentSegment: {
        ...baseSegment,
        distance: 50, // far enough to be kept
        coordinates: [{ data: { latitude: 57.7, longitude: 11.97 }, timeStamp: NOW - 100 }],
      },
    };
    mockGetItem.mockResolvedValue(JSON.stringify(stateWithPoint));
    mockHasStarted.mockResolvedValue(true);
    // Jump the clock past the inactivity window with no new accepted point.
    jest.mocked(Date.now).mockReturnValue(NOW + INACTIVITY_TIMEOUT + 5000);

    await runTask({
      data: { locations: [makeLocation(57.7, 11.97, 45)] }, // bad accuracy → no new movement
      error: null,
    });

    expect(mockStopUpdates).toHaveBeenCalled();
    const written = writtenState();
    expect(written.isTracking).toBe(false);
    expect(written.currentSegment).toBeNull();
    expect(written.hike.segments).toHaveLength(1);
  });

  it("stops a source that still sends after the recording ended", async () => {
    mockGetItem.mockResolvedValue(JSON.stringify(defaultHikeState));
    mockHasStarted.mockResolvedValue(true);

    await runTask({ data: { locations: [makeLocation(57.7, 11.97, 10)] }, error: null });

    expect(mockStopUpdates).toHaveBeenCalledTimes(1);
  });
});

describe("maybeFinalizeStaleHike", () => {
  const point = (timeStamp: number) => ({ data: { latitude: 57.7, longitude: 11.97 }, timeStamp });

  it("returns null when not tracking", async () => {
    expect(await maybeFinalizeStaleHike({ ...defaultHikeState }, NOW)).toBeNull();
  });

  it("returns null when there is no current segment", async () => {
    expect(await maybeFinalizeStaleHike({ ...activeState, currentSegment: null }, NOW)).toBeNull();
  });

  it("returns null while the session is active and recent", async () => {
    const state: StoredHikeState = {
      ...activeState,
      currentSegment: { coordinates: [point(NOW - 1000)], distance: 50, startTime: NOW - 2000 },
    };
    expect(await maybeFinalizeStaleHike(state, NOW)).toBeNull();
  });

  it("finalizes an inactive session, trimming the end to the last movement", async () => {
    const lastMovement = NOW;
    const state: StoredHikeState = {
      ...activeState,
      currentSegment: { coordinates: [point(lastMovement)], distance: 50, startTime: NOW - 1000 },
    };

    const result = await maybeFinalizeStaleHike(state, NOW + INACTIVITY_TIMEOUT + 1);

    if (!result) throw new Error("expected a finalized hike");
    expect(result.isTracking).toBe(false);
    expect(result.currentSegment).toBeNull();
    expect(result.hike.segments).toHaveLength(1);
    expect(result.hike.segments[0]?.endTime).toBe(lastMovement);
    expect(result.hike.totalTime).toBe(lastMovement - (NOW - 1000));
  });

  it.each([
    { recording: "a plain recording", trail: undefined },
    { recording: "a walk of a trail that never loaded", trail: RYA },
  ])("leaves $recording for the user to save", async ({ trail }) => {
    const state: StoredHikeState = {
      ...activeState,
      hike: { ...activeState.hike, trail },
      currentSegment: { coordinates: [point(NOW)], distance: 50, startTime: NOW - 1000 },
    };

    const hike = (await maybeFinalizeStaleHike(state, NOW + INACTIVITY_TIMEOUT + 1))?.hike;

    expect(hike?.segments).toHaveLength(1);
    expect(hike?.autoSave).toBeUndefined();
  });

  it("discards a stale segment that never covered the minimum distance", async () => {
    const state: StoredHikeState = {
      ...activeState,
      currentSegment: { coordinates: [point(NOW)], distance: MIN_SEGMENT_DISTANCE - 1, startTime: NOW - 1000 },
    };

    const result = await maybeFinalizeStaleHike(state, NOW + INACTIVITY_TIMEOUT + 1);

    if (!result) throw new Error("expected a finalized hike");
    expect(result.isTracking).toBe(false);
    expect(result.hike.segments).toHaveLength(0);
    expect(result.hike.totalTime).toBe(0);
  });

  it("rolls back the discarded short segment's distance from the total", async () => {
    // The task had already accumulated the short segment's 9m into totalDistance.
    const state: StoredHikeState = {
      isTracking: true,
      hike: { segments: [], totalDistance: 9, totalTime: 0 },
      currentSegment: { coordinates: [point(NOW)], distance: 9, startTime: NOW - 1000 },
    };

    const result = await maybeFinalizeStaleHike(state, NOW + INACTIVITY_TIMEOUT + 1);

    if (!result) throw new Error("expected a finalized hike");
    expect(result.hike.segments).toHaveLength(0);
    expect(result.hike.totalDistance).toBe(0); // phantom distance removed
  });

  it("clamps the kept time to the hard cap when the user keeps moving", async () => {
    const startTime = NOW;
    // Last movement is well past the cap (user genuinely kept moving for >12h).
    const state: StoredHikeState = {
      ...activeState,
      currentSegment: { coordinates: [point(startTime + MAX_DURATION + 60_000)], distance: 5000, startTime },
    };

    const result = await maybeFinalizeStaleHike(state, startTime + MAX_DURATION + 120_000);

    if (!result) throw new Error("expected a finalized hike");
    expect(result.hike.segments[0]?.endTime).toBe(startTime + MAX_DURATION);
    expect(result.hike.totalTime).toBe(MAX_DURATION);
  });
});

// keep-comment: closes the segment even when the session is not stale, as the cold-launch recovery needs
describe("finalizeActiveSegment", () => {
  const point = (timeStamp: number) => ({ data: { latitude: 57.7, longitude: 11.97 }, timeStamp });

  it("finalizes even a recent, non-stale session (recovery closes it regardless)", async () => {
    const lastMovement = NOW - 1000;
    const state: StoredHikeState = {
      ...activeState,
      currentSegment: { coordinates: [point(lastMovement)], distance: 50, startTime: NOW - 2000 },
    };

    // maybeFinalizeStaleHike would leave this running; finalizeActiveSegment closes it.
    expect(await maybeFinalizeStaleHike(state, NOW)).toBeNull();

    const result = finalizeActiveSegment(state, "recovery");
    expect(result.isTracking).toBe(false);
    expect(result.currentSegment).toBeNull();
    expect(result.hike.segments).toHaveLength(1);
    // End trimmed to the last recorded point, not "now": the process died there.
    expect(result.hike.segments[0]?.endTime).toBe(lastMovement);
    expect(result.hike.totalTime).toBe(lastMovement - (NOW - 2000));
  });

  it("discards a segment that never covered the minimum distance and rolls back its distance", () => {
    const state: StoredHikeState = {
      isTracking: true,
      hike: { segments: [], totalDistance: 9, totalTime: 0 },
      currentSegment: { coordinates: [point(NOW)], distance: 9, startTime: NOW - 1000 },
    };

    const result = finalizeActiveSegment(state, "recovery");
    expect(result.hike.segments).toHaveLength(0);
    expect(result.hike.totalDistance).toBe(0);
    expect(result.isTracking).toBe(false);
  });

  it("clamps the kept time to the hard cap", () => {
    const startTime = NOW;
    const state: StoredHikeState = {
      ...activeState,
      currentSegment: { coordinates: [point(startTime + MAX_DURATION + 60_000)], distance: 5000, startTime },
    };

    const result = finalizeActiveSegment(state, "recovery");
    expect(result.hike.segments[0]?.endTime).toBe(startTime + MAX_DURATION);
    expect(result.hike.totalTime).toBe(MAX_DURATION);
  });

  it("just clears tracking when there is no active segment", () => {
    const result = finalizeActiveSegment({ ...activeState, currentSegment: null }, "recovery");
    expect(result.isTracking).toBe(false);
    expect(result.currentSegment).toBeNull();
    expect(result.hike.segments).toHaveLength(0);
  });
});

// keep-comment: jest runs as iOS, so these cover its tuning; getDistance is mocked, so each test sets the metres
describe("evaluatePoint", () => {
  const point = (timeStamp: number): LocationData => ({ data: { latitude: 57.7, longitude: 11.97 }, timeStamp });

  it("accepts the first point (no previous) with zero distance", () => {
    expect(evaluatePoint(undefined, point(NOW), 10)).toEqual({ accept: true, distance: 0 });
  });

  it("rejects a fix with null accuracy", () => {
    expect(evaluatePoint(undefined, point(NOW), null)).toEqual(rejected("accuracy"));
  });

  it("rejects a fix with zero accuracy", () => {
    expect(evaluatePoint(undefined, point(NOW), 0)).toEqual(rejected("accuracy"));
  });

  it("rejects a fix with negative accuracy (iOS reports it when accuracy is unknown)", () => {
    // Negative accuracy is rejected explicitly; a falsiness check would let -1 through.
    expect(evaluatePoint(undefined, point(NOW), -1)).toEqual(rejected("accuracy"));
  });

  it("accepts a fix whose accuracy sits exactly on the iOS gate (40m)", () => {
    expect(evaluatePoint(undefined, point(NOW), 40)).toEqual({ accept: true, distance: 0 });
  });

  it("rejects a fix just worse than the iOS gate (41m)", () => {
    expect(evaluatePoint(undefined, point(NOW), 41)).toEqual(rejected("accuracy"));
  });

  it("keeps the same 40m gate through a stall", () => {
    expect(evaluatePoint(point(NOW - ACCURACY_STALL_MS - 1000), point(NOW), 41)).toEqual(rejected("accuracy"));
  });

  it("rejects a move that stays within the iOS half-accuracy noise floor", () => {
    mockGetDistance.mockReturnValue(8); // accuracy 20 → floor 10; 8 < 10
    expect(evaluatePoint(point(NOW - 3000), point(NOW), 20)).toEqual(rejected("noise"));
  });

  it("accepts a move that clears the iOS half-accuracy noise floor", () => {
    mockGetDistance.mockReturnValue(12); // accuracy 20 → floor 10; 12 ≥ 10
    expect(evaluatePoint(point(NOW - 3000), point(NOW), 20)).toEqual({ accept: true, distance: 12 });
  });

  it("never drops the step floor below MIN_DISTANCE, even for a pinpoint fix", () => {
    // accuracy 4 → half 2, but MIN_DISTANCE (3) is the floor.
    mockGetDistance.mockReturnValue(2);
    expect(evaluatePoint(point(NOW - 3000), point(NOW), 4)).toEqual(rejected("noise"));
    mockGetDistance.mockReturnValue(3);
    expect(evaluatePoint(point(NOW - 3000), point(NOW), 4)).toEqual({ accept: true, distance: 3 });
  });

  it("rejects an impossible speed when the time delta is valid", () => {
    mockGetDistance.mockReturnValue(80); // 80m in 1s = 80 m/s
    expect(evaluatePoint(point(NOW - 1000), point(NOW), 10)).toEqual(rejected("speed"));
  });

  it("accepts a jump at exactly the burst cap", () => {
    mockGetDistance.mockReturnValue(7); // 7m in 1s = 7 m/s (== MAX_SPEED_BURST, not over)
    expect(evaluatePoint(point(NOW - 1000), point(NOW), 10)).toEqual({ accept: true, distance: 7 });
  });

  it("rejects drift-scale movement between consecutive fixes that the gap cap would allow", () => {
    // 9m in 1s: under the 10 m/s gap cap, over the 7 m/s burst cap.
    mockGetDistance.mockReturnValue(9);
    expect(evaluatePoint(point(NOW - 1000), point(NOW), 10)).toEqual(rejected("speed"));
  });

  it("keeps the wider cap once the gap is past the burst window", () => {
    mockGetDistance.mockReturnValue(90); // 90m over 10s = 9 m/s: over the burst cap, under MAX_SPEED
    expect(evaluatePoint(point(NOW - 10000), point(NOW), 10)).toEqual({ accept: true, distance: 90 });
  });

  it("accepts a large jump over a long gap so the track re-anchors after a suspension", () => {
    mockGetDistance.mockReturnValue(300); // 300m over 120s = 2.5 m/s
    expect(evaluatePoint(point(NOW - 120000), point(NOW), 10)).toEqual({ accept: true, distance: 300 });
  });

  it("falls back to the absolute distance cap when the time delta is not usable", () => {
    mockGetDistance.mockReturnValue(150); // dt = 0, 150 > MAX_DISTANCE
    expect(evaluatePoint(point(NOW), point(NOW), 10)).toEqual(rejected("teleport"));
  });

  it("accepts a within-cap move when the time delta is not usable", () => {
    mockGetDistance.mockReturnValue(50); // dt = 0, 50 ≤ cap and clears the floor
    expect(evaluatePoint(point(NOW), point(NOW), 10)).toEqual({ accept: true, distance: 50 });
  });

  it("rejects the cached position Core Location answers the first subscription with", () => {
    // Stamped well before the recording began.
    const started = NOW;
    expect(evaluatePoint(undefined, point(started - MAX_FIX_AGE - 1000), 10, { trackStartedAt: started })).toEqual(
      rejected("stale"),
    );
  });

  it("keeps a fix stamped just inside the age window", () => {
    const started = NOW;
    expect(evaluatePoint(undefined, point(started - MAX_FIX_AGE + 1000), 10, { trackStartedAt: started })).toEqual({
      accept: true,
      distance: 0,
    });
  });

  it("holds the anchor back for a coarse first fix inside the warm-up window", () => {
    // 30m passes the 40m iOS gate but is coarser than ANCHOR_ACCURACY.
    expect(evaluatePoint(undefined, point(NOW + 2000), 30, { trackStartedAt: NOW })).toEqual(rejected("warmup"));
  });

  it("anchors on a converged first fix immediately", () => {
    expect(evaluatePoint(undefined, point(NOW + 2000), 15, { trackStartedAt: NOW })).toEqual({
      accept: true,
      distance: 0,
    });
  });

  it("takes the coarse fix once the warm-up window has passed, so poor reception only delays the start", () => {
    expect(evaluatePoint(undefined, point(NOW + WARMUP_MS + 1000), 30, { trackStartedAt: NOW })).toEqual({
      accept: true,
      distance: 0,
    });
  });

  it("applies neither the age nor the warm-up rule without a segment start", () => {
    expect(evaluatePoint(undefined, point(NOW - 600_000), 30)).toEqual({ accept: true, distance: 0 });
  });

  it("holds the anchor back only for the first point, not for later ones", () => {
    mockGetDistance.mockReturnValue(20); // accuracy 30 → floor 15; 20 ≥ 15
    expect(evaluatePoint(point(NOW + 1000), point(NOW + 5000), 30, { trackStartedAt: NOW })).toEqual({
      accept: true,
      distance: 20,
    });
  });
});

// keep-comment: a fresh copy of the module as Android, where the same inputs decide differently
describe("evaluatePoint — Android platform divergence", () => {
  function loadAndroid() {
    let evaluatePointFn!: typeof evaluatePoint;
    let getDistanceMock!: jest.Mock;
    jest.isolateModules(() => {
      jest.doMock("react-native", () => ({ Platform: { OS: "android" } }));
      // Dynamic require is required to re-load the module under the forced platform.
      /* eslint-disable @typescript-eslint/no-require-imports */
      evaluatePointFn = require("../location-task").evaluatePoint;
      getDistanceMock = jest.mocked(require("geolib").getDistance);
      /* eslint-enable @typescript-eslint/no-require-imports */
    });
    jest.dontMock("react-native");
    return { evaluatePoint: evaluatePointFn, getDistance: getDistanceMock };
  }

  const point = (timeStamp: number): LocationData => ({ data: { latitude: 57.7, longitude: 11.97 }, timeStamp });

  it("uses a 30m accuracy gate where iOS uses 40m", () => {
    const { evaluatePoint: evalAndroid } = loadAndroid();
    expect(evaluatePoint(undefined, point(NOW), 35)).toEqual({ accept: true, distance: 0 });
    expect(evalAndroid(undefined, point(NOW), 35)).toEqual(rejected("accuracy"));
    expect(evalAndroid(undefined, point(NOW), 30)).toEqual({ accept: true, distance: 0 });
  });

  it("keeps a 25m fix, the shoreline reception the old 15m gate threw away (#239)", () => {
    const { evaluatePoint: evalAndroid } = loadAndroid();
    expect(evalAndroid(undefined, point(NOW), 25)).toEqual({ accept: true, distance: 0 });
  });

  it("relaxes to 40m once nothing has been accepted for the stall window", () => {
    const { evaluatePoint: evalAndroid, getDistance: getDistanceAndroid } = loadAndroid();
    getDistanceAndroid.mockReturnValue(40);
    const stale = point(NOW - ACCURACY_STALL_MS - 1000);
    expect(evalAndroid(stale, point(NOW), 35)).toEqual({ accept: true, distance: 40 });
  });

  it("never relaxes past 40m, however long the track has stalled", () => {
    const { evaluatePoint: evalAndroid, getDistance: getDistanceAndroid } = loadAndroid();
    getDistanceAndroid.mockReturnValue(40);
    expect(evalAndroid(point(NOW - ACCURACY_STALL_MS - 1000), point(NOW), 41)).toEqual(rejected("accuracy"));
    expect(evalAndroid(point(0), point(NOW), 41)).toEqual(rejected("accuracy"));
    expect(evalAndroid(undefined, point(NOW), 41, { trackStartedAt: 0 })).toEqual(rejected("accuracy"));
  });

  it("holds the strict gate while points are still arriving", () => {
    const { evaluatePoint: evalAndroid, getDistance: getDistanceAndroid } = loadAndroid();
    getDistanceAndroid.mockReturnValue(40);
    expect(evalAndroid(point(NOW - ACCURACY_STALL_MS), point(NOW), 35)).toEqual(rejected("accuracy"));
  });

  it("measures the stall from the segment start when nothing has been accepted yet", () => {
    const { evaluatePoint: evalAndroid } = loadAndroid();
    // A segment open past the stall window with no usable fix takes a mediocre one, so recording starts.
    expect(evalAndroid(undefined, point(NOW), 35, { trackStartedAt: NOW - WARMUP_MS - 1000 })).toEqual({
      accept: true,
      distance: 0,
    });
    // Just-started segment: the strict gate still applies.
    expect(evalAndroid(undefined, point(NOW), 35, { trackStartedAt: NOW - 1000 })).toEqual(rejected("accuracy"));
  });

  it("halves the noise floor when the distance covered shows walking pace", () => {
    const { evaluatePoint: evalAndroid, getDistance: getDistanceAndroid } = loadAndroid();
    getDistanceAndroid.mockReturnValue(8);
    // 8 m in 3 s ≈ 2.7 m/s is travel, so the floor at 12 m accuracy is 6. keep-comment: test arithmetic
    expect(evalAndroid(point(NOW - 3000), point(NOW), 12)).toEqual({ accept: true, distance: 8 });
  });

  it("keeps the full accuracy radius as the noise floor for a standing phone's drift", () => {
    const { evaluatePoint: evalAndroid, getDistance: getDistanceAndroid } = loadAndroid();
    mockGetDistance.mockReturnValue(8);
    getDistanceAndroid.mockReturnValue(8);
    // 8 m over 30 s ≈ 0.27 m/s is drift, so the floor is the full 12; iOS halves regardless. keep-comment: test arithmetic
    expect(evaluatePoint(point(NOW - 30_000), point(NOW), 12)).toEqual({ accept: true, distance: 8 });
    expect(evalAndroid(point(NOW - 30_000), point(NOW), 12)).toEqual(rejected("noise"));
  });
});

// Loaded as Android, whose tuning tells the cases apart.
describe("ingestFixes — what it hands the filter", () => {
  function loadAndroid() {
    let mod!: typeof import("../location-task");
    let getItem!: jest.Mock;
    let setItem!: jest.Mock;
    let getDistance!: jest.Mock;
    let info!: jest.SpyInstance;
    jest.isolateModules(() => {
      jest.doMock("react-native", () => ({ Platform: { OS: "android" } }));
      /* eslint-disable @typescript-eslint/no-require-imports */
      mod = require("../location-task");
      const storage = require("@react-native-async-storage/async-storage");
      getDistance = jest.mocked(require("geolib").getDistance);
      info = jest.spyOn(require("../logger").logger, "info").mockImplementation(() => undefined);
      /* eslint-enable @typescript-eslint/no-require-imports */
      getDistance.mockReturnValue(0);
      getItem = jest.mocked(storage.getItem);
      setItem = jest.mocked(storage.setItem);
    });
    jest.dontMock("react-native");
    setItem.mockResolvedValue(undefined);
    // Re-requiring the module re-runs defineTask, so locationTaskCallback is the Android copy's.
    return {
      ingestFixes: mod.ingestFixes,
      finalizeActiveSegment: mod.finalizeActiveSegment,
      getItem,
      setItem,
      getDistance,
      info,
      taskCallback: locationTaskCallback,
    };
  }

  const lastWritten = (setItem: jest.Mock): StoredHikeState => {
    const call = setItem.mock.calls.at(-1);
    if (!call) throw new Error("expected a write");
    return JSON.parse(call[1]) as StoredHikeState;
  };

  beforeEach(() => {
    jest.spyOn(Date, "now").mockReturnValue(NOW);
  });

  afterAll(() => jest.restoreAllMocks());

  const poorFix: RawFix = { latitude: 57.7, longitude: 11.97, accuracy: 35, timestamp: NOW };

  const stateWithSegmentStart = (startTime: number) =>
    JSON.stringify({ ...activeState, currentSegment: { ...baseSegment, startTime } });

  it("takes a mediocre first fix once the segment has waited out the stall window", async () => {
    const { ingestFixes: ingest, getItem, setItem } = loadAndroid();
    getItem.mockResolvedValue(stateWithSegmentStart(NOW - WARMUP_MS - 1000));

    await ingest([poorFix]);

    expect(lastWritten(setItem).currentSegment?.coordinates).toHaveLength(1);
  });

  it("holds the strict gate for a segment that just started", async () => {
    const { ingestFixes: ingest, getItem, setItem } = loadAndroid();
    getItem.mockResolvedValue(stateWithSegmentStart(NOW - 1000));

    await ingest([poorFix]);

    expect(lastWritten(setItem).currentSegment?.coordinates).toHaveLength(0);
  });

  const walked: StoredHikeState = {
    ...activeState,
    currentSegment: {
      ...baseSegment,
      coordinates: [{ data: { latitude: 57.7, longitude: 11.97 }, timeStamp: NOW - 3000 }],
    },
  };

  it("keeps a walked 8m step even when the fix reports standing still", async () => {
    const { ingestFixes: ingest, getItem, setItem, getDistance } = loadAndroid();
    getItem.mockResolvedValue(JSON.stringify(walked));
    getDistance.mockReturnValue(8);

    await ingest([{ latitude: 57.7, longitude: 11.97, accuracy: 12, timestamp: NOW, speed: 0 }]);

    expect(lastWritten(setItem).currentSegment?.coordinates).toHaveLength(2);
  });

  it("counts fixes per reason and accuracy band into the stored state", async () => {
    const { ingestFixes: ingest, getItem, setItem, getDistance } = loadAndroid();
    getItem.mockResolvedValue(JSON.stringify(walked));
    getDistance.mockReturnValue(8);

    await ingest([
      { latitude: 57.7, longitude: 11.97, accuracy: 35, timestamp: NOW - 2000 },
      { latitude: 57.7, longitude: 11.97, accuracy: 12, timestamp: NOW, speed: 0 },
    ]);

    expect(lastWritten(setItem).filterStats).toEqual({
      accepted: 1,
      rejected: { accuracy: 1 },
      accuracyBuckets: { le20: 1, le40: 1 },
      longestGapMs: 3000,
      longestFixGapMs: 2000,
      lastFixAt: NOW,
      longestStepM: 8,
      reportedStillButMoving: 1,
    });
  });

  it("adds to the stats a previous batch left in storage", async () => {
    const { ingestFixes: ingest, getItem, setItem } = loadAndroid();
    getItem.mockResolvedValue(
      JSON.stringify({
        ...walked,
        filterStats: {
          accepted: 4,
          rejected: { accuracy: 2 },
          accuracyBuckets: { le40: 2 },
          longestGapMs: 9000,
          longestStepM: 30,
          reportedStillButMoving: 0,
        },
      }),
    );

    await ingest([{ latitude: 57.7, longitude: 11.97, accuracy: 35, timestamp: NOW }]);

    const stats = lastWritten(setItem).filterStats;
    expect(stats?.rejected).toEqual({ accuracy: 3 });
    expect(stats?.accuracyBuckets).toEqual({ le40: 3 });
    expect(stats?.accepted).toBe(4);
  });

  // The background task builds the RawFix itself, so speed survives that mapping too.
  it("maps speed off the LocationObject the background task receives", async () => {
    const { setItem, getItem, getDistance, taskCallback } = loadAndroid();
    getItem.mockResolvedValue(JSON.stringify(walked));
    getDistance.mockReturnValue(8);

    await taskCallback({ data: { locations: [makeLocation(57.7, 11.97, 12, NOW, 1.3)] }, error: null });

    expect(lastWritten(setItem).filterStats?.reportedStillButMoving).toBe(0);
  });

  it("logs the stats when the segment is finalized, without positions, and drops them", () => {
    const { finalizeActiveSegment: finalize, info } = loadAndroid();
    const state: StoredHikeState = {
      ...walked,
      filterStats: {
        accepted: 1,
        rejected: { noise: 2 },
        accuracyBuckets: { le20: 3 },
        longestGapMs: 3000,
        longestFixGapMs: 45_000,
        lastFixAt: NOW - 90_000,
        longestStepM: 8,
        reportedStillButMoving: 1,
      },
    };

    const finalized = finalize(state, "recovery");

    expect(info).toHaveBeenCalledWith(
      "Hike recording segment ended",
      expect.objectContaining({
        reason: "recovery",
        points: 1,
        segmentMetres: 0,
        fixesReceived: 3,
        accepted: 1,
        rejected_noise: 2,
        accuracy_le20: 3,
        longestGapMs: 3000,
        longestFixGapMs: 45_000,
        msSinceLastFix: 90_000,
        longestStepM: 8,
        reportedStillButMoving: 1,
      }),
    );
    const context = info.mock.calls[0][1] as Record<string, unknown>;
    expect(Object.keys(context).some((key) => /latitude|longitude|coord/i.test(key))).toBe(false);
    expect(finalized.filterStats).toBeUndefined();
  });

  it("records the longest gap between fixes the OS delivered, accepted or not", async () => {
    const { ingestFixes: ingest, getItem, setItem } = loadAndroid();
    const filterStats = {
      accepted: 0,
      rejected: {},
      accuracyBuckets: {},
      longestGapMs: 0,
      longestStepM: 0,
      reportedStillButMoving: 0,
      lastFixAt: NOW - 40_000,
    };
    getItem.mockResolvedValue(JSON.stringify({ ...walked, filterStats }));

    await ingest([{ latitude: 57.7, longitude: 11.97, accuracy: 500, timestamp: NOW }]);

    const stats = lastWritten(setItem).filterStats;
    expect(stats?.longestFixGapMs).toBe(40_000);
    expect(stats?.lastFixAt).toBe(NOW);
    expect(stats?.rejected.accuracy).toBe(1);
  });
});

describe("ingestFixes", () => {
  beforeEach(() => {
    jest.spyOn(Date, "now").mockReturnValue(NOW);
    mockGetItem.mockResolvedValue(JSON.stringify(activeState));
    mockSetItem.mockResolvedValue(undefined);
  });

  afterAll(() => jest.restoreAllMocks());

  const fix = (accuracy: number, timestamp = NOW): RawFix => ({
    latitude: 57.7,
    longitude: 11.97,
    accuracy,
    timestamp,
  });

  it("is not recording and writes nothing when no recording is active", async () => {
    mockGetItem.mockResolvedValue(JSON.stringify({ ...activeState, isTracking: false }));

    const result = await ingestFixes([fix(10)]);

    expect(result.isRecording).toBe(false);
    expect(mockSetItem).not.toHaveBeenCalled();
  });

  it("stores a batch's points and distance, and goes on recording", async () => {
    const stateWithPoint: StoredHikeState = {
      ...activeState,
      currentSegment: {
        ...baseSegment,
        coordinates: [{ data: { latitude: 57.7, longitude: 11.97 }, timeStamp: NOW - 100 }],
      },
    };
    mockGetItem.mockResolvedValue(JSON.stringify(stateWithPoint));
    mockGetDistance.mockReturnValueOnce(50).mockReturnValueOnce(30);

    const result = await ingestFixes([fix(10, NOW + 6000), fix(10, NOW + 12000)]);

    expect(result.isRecording).toBe(true);
    const written = writtenState();
    expect(written.currentSegment.coordinates).toHaveLength(3);
    expect(written.hike.totalDistance).toBe(80);
  });

  it("ends the recording when the batch leaves the session stale", async () => {
    const stateWithPoint: StoredHikeState = {
      ...activeState,
      currentSegment: {
        ...baseSegment,
        distance: 50, // far enough to be kept
        coordinates: [{ data: { latitude: 57.7, longitude: 11.97 }, timeStamp: NOW - 100 }],
      },
    };
    mockGetItem.mockResolvedValue(JSON.stringify(stateWithPoint));
    jest.mocked(Date.now).mockReturnValue(NOW + INACTIVITY_TIMEOUT + 5000);

    // Bad accuracy → no accepted movement, so the session goes stale and finalizes.
    const result = await ingestFixes([fix(45)]);

    expect(result.isRecording).toBe(false);
    const written = writtenState();
    expect(written.isTracking).toBe(false);
    expect(written.hike.segments).toHaveLength(1);
  });
});

describe("survivedRestart", () => {
  const point = (timeStamp: number) => ({ data: { latitude: 57.7, longitude: 11.97 }, timeStamp });
  const withLastFix = (timeStamp: number): StoredHikeState => ({
    ...activeState,
    currentSegment: { coordinates: [point(timeStamp)], distance: 50, startTime: timeStamp - 1000 },
  });

  it("keeps a running task whose last fix is within the grace", () => {
    expect(survivedRestart(withLastFix(NOW - RESTART_GRACE), true, NOW)).toBe(true);
  });

  // Restored only at this launch, its next fix may come from far away. keep-comment: the straight-line case the pause guards
  it("pauses a running task whose last fix is older than the grace", () => {
    expect(survivedRestart(withLastFix(NOW - RESTART_GRACE - 1), true, NOW)).toBe(false);
  });

  it("pauses when the task is not running", () => {
    expect(survivedRestart(withLastFix(NOW), false, NOW)).toBe(false);
  });

  it("measures from the segment start before the first fix", () => {
    const state: StoredHikeState = { ...activeState, currentSegment: { ...baseSegment, startTime: NOW - 1000 } };
    expect(survivedRestart(state, true, NOW)).toBe(true);
  });

  it("has nothing to keep when not tracking", () => {
    expect(survivedRestart({ ...defaultHikeState }, true, NOW)).toBe(false);
  });
});

describe("hasHikeInProgress", () => {
  it("is false with nothing stored", async () => {
    mockGetItem.mockResolvedValue(null);
    await expect(hasHikeInProgress()).resolves.toBe(false);
  });

  it("is true while recording", async () => {
    mockGetItem.mockResolvedValue(JSON.stringify(activeState));
    await expect(hasHikeInProgress()).resolves.toBe(true);
  });

  it("is true for a paused hike with walked segments", async () => {
    const paused: StoredHikeState = {
      isTracking: false,
      currentSegment: null,
      hike: { segments: [{ ...baseSegment, endTime: NOW }], totalDistance: 400, totalTime: 1000 },
    };
    mockGetItem.mockResolvedValue(JSON.stringify(paused));
    await expect(hasHikeInProgress()).resolves.toBe(true);
  });
});

describe("onHikeStateChange", () => {
  it("tells listeners when the hike is cleared, not on every write, until they unsubscribe", async () => {
    mockGetItem.mockResolvedValue(null);
    mockSetItem.mockResolvedValue(undefined);
    const listener = jest.fn();
    const unsubscribe = onHikeStateChange(listener);

    await mutateHikeState(() => defaultHikeState);
    expect(listener).not.toHaveBeenCalled();
    await clearHikeState();
    unsubscribe();
    await clearHikeState();

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("tells listeners when recording starts and pauses, but not when points are added", async () => {
    let stored: string | null = null;
    mockGetItem.mockImplementation(async () => stored);
    mockSetItem.mockImplementation(async (_key: string, value: string) => {
      stored = value;
    });
    const listener = jest.fn();
    const unsubscribe = onHikeStateChange(listener);

    await mutateHikeState((state) => ({ ...state, isTracking: true }));
    expect(listener).toHaveBeenCalledTimes(1);
    await mutateHikeState((state) => ({ ...state, hike: { ...state.hike, totalDistance: 120 } }));
    expect(listener).toHaveBeenCalledTimes(1);
    await mutateHikeState((state) => ({ ...state, isTracking: false }));
    unsubscribe();

    expect(listener).toHaveBeenCalledTimes(2);
  });
});
