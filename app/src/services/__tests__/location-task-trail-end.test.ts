// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { ActiveHike, LatLng } from "@/data/types";
import {
  clearHikeState,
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
  // keep-comment: the first point within 50 m of the trail's end
  expect(hike.segments[0]?.coordinates.at(-1)?.data).toEqual(TRAIL.at(-5));
  expect(hike.totalDistance).toBeCloseTo(hike.segments[0]?.distance ?? 0);
});

it("ends a walk whose points come one at a time", async () => {
  await startWalk();

  let recordedFixes = 0;
  for (const fix of fixesAlong(TRAIL)) {
    if ((await ingestFixes([fix])).isRecording) recordedFixes++;
  }

  // keep-comment: the fix that ends it is the fifth from the last
  expect(recordedFixes).toBe(TRAIL.length - 5);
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

  expect((await readTrailEnd("rya"))?.isReached([north(0.005, 0.01)])).toBe(true);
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
