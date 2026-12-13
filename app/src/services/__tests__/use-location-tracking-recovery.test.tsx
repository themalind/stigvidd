// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import * as Location from "expo-location";
import { AppState, Platform } from "react-native";
import { drainLiveLocation } from "@/services/live-location";
import { LOCATION_TASK_NAME, readHikeState, writeHikeState } from "@/services/location-task";
import { setHikeRecoveryAttempted, useLocationTracking } from "@/services/use-location-tracking";
import { fix, NOW, segment, storedHike } from "@/test/fixtures/recording";
import { settle } from "@/test/flush";
import { renderHookWithProviders } from "@/test/render";

jest.mock("expo-location");
jest.mock("expo-task-manager");
jest.mock("@/services/live-location");

const hasStarted = jest.mocked(Location.hasStartedLocationUpdatesAsync);
const stopUpdates = jest.mocked(Location.stopLocationUpdatesAsync);

// Still marked active in storage, as when the process dies during a recording.
async function interruptHike({ lastFix }: { lastFix: number }) {
  const coordinates = [fix(NOW - 120_000), fix(lastFix)];
  await writeHikeState(
    storedHike({
      isTracking: true,
      hike: { segments: [], totalDistance: 400, totalTime: 0 },
      currentSegment: segment({ coordinates, distance: 400, startTime: NOW - 180_000 }),
    }),
  );
}

async function mount() {
  const rendered = await renderHookWithProviders(useLocationTracking);
  // keep-comment: the mount effect recovers, then reads storage into React state
  await settle();
  await settle();
  return rendered;
}

beforeEach(async () => {
  setHikeRecoveryAttempted(false);
  hasStarted.mockResolvedValue(true);
  stopUpdates.mockResolvedValue(undefined);
  jest.mocked(drainLiveLocation).mockResolvedValue([]);
  jest.spyOn(AppState, "addEventListener").mockReturnValue({ remove: jest.fn() });
  jest.spyOn(Date, "now").mockReturnValue(NOW);
});

describe("the first mount of a process", () => {
  // keep-comment: resuming would let a fix captured hours later draw a straight line across the map
  it("recovers a killed recording as paused, keeping what was walked", async () => {
    await interruptHike({ lastFix: NOW - 90_000 });
    const { result } = await mount();

    expect(result.current.isTracking).toBe(false);
    expect(result.current.currentSegment).toBeNull();

    const stored = await readHikeState();
    expect(stored).toMatchObject({
      isTracking: false,
      hike: { segments: [expect.objectContaining({ distance: 400 })], totalDistance: 400 },
    });
    // Closed at the last fix, so the timer does not count the time the app was dead.
    expect(stored.hike.segments[0]?.endTime).toBe(NOW - 90_000);
    expect(stopUpdates).toHaveBeenCalledWith(LOCATION_TASK_NAME);
  });

  it("still shows the stored hike when recovering it fails", async () => {
    hasStarted.mockRejectedValue(new Error("task manager unavailable"));
    await interruptHike({ lastFix: NOW - 90_000 });
    const { result } = await mount();

    expect(result.current.currentSegment).toMatchObject({ distance: 400 });
    expect(result.current.hike.totalDistance).toBe(400);
  });

  it("keeps recording when the task Android restarted is still writing", async () => {
    jest.replaceProperty(Platform, "OS", "android");
    await interruptHike({ lastFix: NOW - 30_000 });
    const { result } = await mount();

    expect(hasStarted).toHaveBeenCalledWith(LOCATION_TASK_NAME);
    expect(stopUpdates).not.toHaveBeenCalled();
    expect(result.current.isTracking).toBe(true);
    expect((await readHikeState()).isTracking).toBe(true);
  });
});

// keep-comment: a remount is a screen being reopened, so the live recording must not be closed under the user
it("leaves an active recording running on a later mount in the same process", async () => {
  const first = await mount();
  await first.unmount();
  stopUpdates.mockClear();

  await interruptHike({ lastFix: NOW - 90_000 });
  const { result } = await mount();

  expect(result.current.isTracking).toBe(true);
  expect(result.current.currentSegment).toMatchObject({ distance: 400 });
  expect(stopUpdates).not.toHaveBeenCalled();
});
