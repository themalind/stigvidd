// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { ActiveHike, LatLng } from "@/data/types";
import {
  clearHikeState,
  INACTIVITY_TIMEOUT,
  ingestFixes,
  MIN_SEGMENT_DISTANCE,
  RawFix,
  readHikeState,
  writeHikeState,
} from "@/services/location-task";
import { logger } from "@/services/logger";
import { notifyTrailEnd } from "@/services/trail-end-notification";
import { clearTrailGoal, readTrailEnd, saveTrailGoal, TRAIL_GOAL_KEY } from "@/services/trail-goal";
import { deferred } from "@/test/deferred";
import { defined } from "@/test/defined";
import { NOW, segment, storedHike } from "@/test/fixtures/recording";
import { north, RYA } from "@/test/fixtures/trail";
import AsyncStorage from "@react-native-async-storage/async-storage";

jest.mock("expo-task-manager", () => ({ defineTask: jest.fn() }));
jest.mock("expo-location");
jest.mock("@/services/trail-end-notification");

const mockNotify = jest.mocked(notifyTrailEnd);
const mockRemoveItem = jest.mocked(AsyncStorage.removeItem);
const realRemoveItem = mockRemoveItem.getMockImplementation();

const TRAIL = north(0, 0.01);
const HOME = north(0, 0.01).reverse();
const STEP_MS = 8_000;

// keep-comment: a fix every 8 s, 11 m apart: walking pace
function fixesAlong(points: LatLng[]): RawFix[] {
  return points.map((point, index) => ({ ...point, accuracy: 5, timestamp: NOW + index * STEP_MS }));
}

async function startWalk(hike: Partial<ActiveHike> = { trail: RYA }) {
  await writeHikeState(
    storedHike({
      isTracking: true,
      hike: { segments: [], totalDistance: 0, totalTime: 0, ...hike },
      currentSegment: segment({ startTime: NOW }),
    }),
  );
}

// keep-comment: nothing in memory, only what the phone has stored
async function newProcess(storedGoal: string | null) {
  await clearTrailGoal();
  if (storedGoal !== null) await AsyncStorage.setItem(TRAIL_GOAL_KEY, storedGoal);
}

beforeEach(async () => {
  jest.spyOn(Date, "now").mockReturnValue(NOW + 200 * STEP_MS);
  await saveTrailGoal({ trailIdentifier: "rya", path: TRAIL, coveredParts: [] });
});

afterEach(() => {
  if (realRemoveItem) mockRemoveItem.mockImplementation(realRemoveItem);
});

it("ends the walk at the trail, without the way home that came in the same batch", async () => {
  await startWalk();

  await expect(ingestFixes(fixesAlong([...TRAIL, ...HOME]))).resolves.toEqual({ isRecording: false });

  const { isTracking, hike } = await readHikeState();
  expect(isTracking).toBe(false);
  expect(hike.trailEnd).toBe("reached");
  expect(hike.segments).toHaveLength(1);
  // keep-comment: the first point within 15 m of the trail's end
  expect(hike.segments[0]?.coordinates.at(-1)?.data).toEqual(TRAIL.at(-2));
  expect(hike.totalDistance).toBeCloseTo(hike.segments[0]?.distance ?? 0);
});

it("ends a walk whose points come one at a time", async () => {
  await startWalk();

  let recordedFixes = 0;
  for (const fix of fixesAlong(TRAIL)) {
    if ((await ingestFixes([fix])).isRecording) recordedFixes++;
  }

  // keep-comment: the fix that ends it is the last but one
  expect(recordedFixes).toBe(TRAIL.length - 2);
});

it("keeps the drive home out of a walk that stopped 45 m before the trail's end", async () => {
  const toTheCar = north(0, 0.0096);
  const home = { latitude: 57.75, longitude: 12.9, accuracy: 5, timestamp: NOW + 200 * STEP_MS };
  await startWalk({ trail: RYA, totalDistance: 500 });
  await ingestFixes(fixesAlong(toTheCar));
  const walked = (await readHikeState()).hike.totalDistance;

  await expect(ingestFixes([home])).resolves.toEqual({ isRecording: false });

  const { hike } = await readHikeState();
  expect(hike.trailEnd).toBe("reached");
  expect(hike.segments[0]?.coordinates.map((point) => point.data)).toEqual(toTheCar);
  expect(hike.totalDistance).toBeCloseTo(walked);
  expect(hike.segments[0]?.distance).toBeCloseTo(walked - 500);
  expect(hike.totalTime).toBe((toTheCar.length - 1) * STEP_MS);
});

it("keeps the last 8 m that made the trail complete, and the time the walk was stopped", async () => {
  const at = (metres: number, aside = 0) => ({ latitude: 57.7 + metres / 111_320, longitude: 12.9 + aside / 59_500 });
  // keep-comment: the trail's metres 63 to 1063 of 1113 before the pause, which is 89.8 %
  const beforePause = Array.from({ length: 51 }, (_, i) => ({ data: at(63 + i * 20), timeStamp: NOW }));
  const aside = [28, 42, 56].map((metres) => at(1071, metres));
  const fixes = fixesAlong([at(1063), at(1071), ...aside]);
  await startWalk({ trail: RYA, segments: [segment({ coordinates: beforePause, distance: 1000 })] });

  await ingestFixes(fixes);

  const { hike } = await readHikeState();
  expect(hike.trailEnd).toBe("reached");
  expect(hike.trailEndedAt).toBe(fixes.at(-1)?.timestamp);
  expect(hike.autoSave).toBe("waiting");
  expect(hike.segments).toHaveLength(2);
});

it("keeps what was cut off beside the walk, from the point where it was cut", async () => {
  const home = { latitude: 57.75, longitude: 12.9 };
  await startWalk();

  await ingestFixes(fixesAlong(north(0, 0.0096)));
  await ingestFixes([{ ...home, accuracy: 5, timestamp: NOW + 200 * STEP_MS }]);

  const { hike } = await readHikeState();
  const cutOff = defined(hike.cutOff, "what was cut off");
  expect(cutOff.coordinates.map((point) => point.data)).toEqual([north(0, 0.0096).at(-1), home]);
  expect(cutOff).toMatchObject({ startTime: hike.segments[0]?.endTime, endTime: NOW + 200 * STEP_MS });
  expect(cutOff.distance).toBeGreaterThan(4_000);
});

it("does not cut the last metres of a loop begun 90 m after its start, with a fix every 4 m", async () => {
  const side = Array.from({ length: 85 }, (_, i) => i * 4);
  const loop = [
    ...side.map((m) => ({ up: m, right: 0 })),
    ...side.map((m) => ({ up: 340, right: m })),
    ...side.map((m) => ({ up: 340 - m, right: 340 })),
    ...side.map((m) => ({ up: 0, right: 340 - m })),
    { up: 0, right: 0 },
  ].map(({ up, right }) => ({ latitude: 57.7 + up / 111_320, longitude: 12.9 + right / 59_500 }));
  const walked = [...loop.slice(22), ...loop.slice(1, 23)];
  await saveTrailGoal({ trailIdentifier: "rya", path: loop, coveredParts: [] });
  await startWalk();

  await ingestFixes(fixesAlong(walked));

  const { hike } = await readHikeState();
  expect(hike.trailEnd).toBe("reached");
  // keep-comment: the first point within 15 m of where it began, 4 m apart
  expect(hike.segments[0]?.coordinates).toHaveLength(walked.length - 3);
});

it("ends a walk that stands 22 m from the trail's end when the phone is that unsure of where it is", async () => {
  const fixes = fixesAlong(north(0, 0.0098));
  const last = defined(fixes.at(-1), "the last fix");
  await startWalk();
  await ingestFixes(fixes);
  expect((await readHikeState()).isTracking).toBe(true);

  await ingestFixes([{ ...last, accuracy: 25, timestamp: last.timestamp + STEP_MS }]);

  const { hike } = await readHikeState();
  expect(hike.trailEnd).toBe("reached");
  expect(hike.trailEndedAt).toBe(last.timestamp + STEP_MS);
  expect(hike.segments[0]?.coordinates).toHaveLength(fixes.length);
});

it("ends a walk that goes on in a new process", async () => {
  await startWalk();
  await newProcess(await AsyncStorage.getItem(TRAIL_GOAL_KEY));

  await ingestFixes(fixesAlong(TRAIL));

  expect((await readHikeState()).hike.trailEnd).toBe("reached");
});

it("ends a walk that had already arrived when its trail was loaded, at a fix too close to be kept", async () => {
  await newProcess(null);
  await startWalk();
  await ingestFixes(fixesAlong(TRAIL));
  await saveTrailGoal({ trailIdentifier: "rya", path: TRAIL, coveredParts: [] });

  await ingestFixes(fixesAlong(TRAIL).slice(-1));

  const { hike } = await readHikeState();
  expect(hike.trailEnd).toBe("reached");
  expect(hike.segments[0]?.coordinates).toHaveLength(TRAIL.length);
});

it("counts what earlier walks covered", async () => {
  await saveTrailGoal({ trailIdentifier: "rya", path: TRAIL, coveredParts: [north(0, 0.005)] });
  await startWalk();

  await ingestFixes(fixesAlong(north(0.005, 0.01)));

  expect((await readHikeState()).hike.trailEnd).toBe("reached");
});

it.each([
  { walk: "a plain recording", hike: {} },
  { walk: "another trail than the stored one", hike: { trail: { ...RYA, identifier: "toarp" } } },
  { walk: "a walk that went on past the end", hike: { trail: RYA, trailEnd: "passed" as const } },
])("goes on recording $walk", async ({ hike }) => {
  await startWalk(hike);

  await expect(ingestFixes(fixesAlong(TRAIL))).resolves.toEqual({ isRecording: true });

  const state = await readHikeState();
  expect(state.isTracking).toBe(true);
  expect(state.currentSegment?.coordinates).toHaveLength(TRAIL.length);
  expect(mockNotify).not.toHaveBeenCalled();
});

it("goes on until the new stretch is long enough to be kept", async () => {
  await startWalk({
    trail: RYA,
    segments: [segment({ coordinates: north(0, 0.0094).map((data) => ({ data, timeStamp: NOW })), distance: 1000 })],
  });

  await ingestFixes(fixesAlong(north(0.0097, 0.0097)));
  expect((await readHikeState()).isTracking).toBe(true);

  await ingestFixes(fixesAlong(north(0.0097, 0.01)).slice(1));
  const { hike } = await readHikeState();
  expect(hike.trailEnd).toBe("reached");
  expect(hike.segments.at(-1)?.distance).toBeGreaterThanOrEqual(MIN_SEGMENT_DISTANCE);
});

it("keeps the points when the stored trail cannot be read", async () => {
  await newProcess("{");
  const warn = jest.spyOn(logger, "warn").mockImplementation(() => {});
  await startWalk();

  await ingestFixes(fixesAlong(TRAIL));

  expect((await readHikeState()).currentSegment?.coordinates).toHaveLength(TRAIL.length);
  expect(warn).toHaveBeenCalled();
});

it("measures against the latest goal when one is saved while the stored one is being read", async () => {
  const reading = deferred<string | null>();
  await newProcess(null);
  jest.mocked(AsyncStorage.getItem).mockReturnValueOnce(reading.promise);
  const first = readTrailEnd("rya");
  await saveTrailGoal({ trailIdentifier: "rya", path: TRAIL, coveredParts: [north(0, 0.005)] });

  reading.resolve(JSON.stringify({ trailIdentifier: "rya", path: TRAIL, coveredParts: [] }));
  await first;

  expect((await readTrailEnd("rya"))?.pointsToEnd([north(0.005, 0.01)])).not.toBeNull();
});

it("forgets the trail when the recording is cleared", async () => {
  await clearHikeState();

  await expect(readTrailEnd("rya")).resolves.toBeNull();
});

it("does not lose the walk when its trail cannot be cleared", async () => {
  await startWalk();
  mockRemoveItem.mockImplementation(async (key) => {
    if (key === TRAIL_GOAL_KEY) throw new Error("disk full");
    await realRemoveItem?.(key);
  });

  await expect(clearHikeState()).rejects.toThrow("disk full");

  expect((await readHikeState()).hike.trail).toEqual(RYA);
});

it("tells the user once, and not of the way home", async () => {
  await startWalk();

  await ingestFixes(fixesAlong(TRAIL));
  await ingestFixes(fixesAlong(HOME));

  expect(mockNotify).toHaveBeenCalledTimes(1);
  expect(mockNotify).toHaveBeenCalledWith("Rya åsar");
});

describe("a walk left running partway", () => {
  const HALFWAY = north(0, 0.005);
  // keep-comment: straight east from there, 12 m a step, so the first two are still within 25 m of the trail
  const EAST = Array.from({ length: 20 }, (_, index) => ({ latitude: 57.705, longitude: 12.9 + (index + 1) * 0.0002 }));

  async function forget(points: LatLng[], hike?: Partial<ActiveHike>) {
    await startWalk(hike);
    await ingestFixes(fixesAlong(points));
    jest.mocked(Date.now).mockReturnValue(NOW + points.length * STEP_MS + INACTIVITY_TIMEOUT + 1);
    await ingestFixes([]);
    return readHikeState();
  }

  it("is saved up to where it left the trail, and the way home is kept aside", async () => {
    const { isTracking, hike } = await forget([...HALFWAY, ...EAST]);

    expect(isTracking).toBe(false);
    expect(hike.autoSave).toBe("waiting");
    expect(hike.trailEnd).toBeUndefined();
    const saved = hike.segments[0]?.coordinates.map(({ data }) => data);
    expect(saved).toEqual([...HALFWAY, ...EAST.slice(0, 2)]);
    expect(hike.cutOff?.coordinates.at(-1)?.data).toEqual(EAST.at(-1));
  });

  it.each([
    { walk: "was never on the trail", points: EAST.slice(4), hike: undefined },
    { walk: "went on past the trail's end", points: HALFWAY, hike: { trail: RYA, trailEnd: "passed" as const } },
  ])("is left whole for the user to save when it $walk", async ({ points, hike: started }) => {
    const { isTracking, hike } = await forget(points, started);

    expect(isTracking).toBe(false);
    expect(hike.autoSave).toBeUndefined();
    expect(hike.segments[0]?.coordinates).toHaveLength(points.length);
  });
});
