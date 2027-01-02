// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

// keep-comment: location-task runs for real against the AsyncStorage mock; only what lies below it is faked

import { permission } from "@/test/location";
import {
  addLiveLocationListener,
  drainLiveLocation,
  isLiveLocationAvailable,
  startLiveLocation,
  stopLiveLocation,
} from "@/services/live-location";
import {
  getBackgroundPermissionsAsync,
  hasStartedLocationUpdatesAsync,
  requestBackgroundPermissionsAsync,
  requestForegroundPermissionsAsync,
  startLocationUpdatesAsync,
  stopLocationUpdatesAsync,
  watchPositionAsync,
} from "expo-location";
import { userAtom } from "@/atoms/auth-atoms";
import { snackbarAtom } from "@/atoms/snackbar-atoms";
import { Segment } from "@/data/types";
import {
  LOCATION_TASK_NAME,
  MIN_SEGMENT_DISTANCE,
  StoredHikeState,
  readHikeState,
  writeHikeState,
} from "@/services/location-task";
import { getDialog, hideDialog } from "@/services/dialog";
import { setHikeRecoveryAttempted, useLocationTracking } from "@/services/use-location-tracking";
import { deferred } from "@/test/deferred";
import { defined } from "@/test/defined";
import { fix, NOW, segment, storedHike } from "@/test/fixtures/recording";
import { RYA } from "@/test/fixtures/trail";
import { settle } from "@/test/flush";
import { renderWithProviders } from "@/test/render";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, waitFor } from "@testing-library/react-native";
import { AppState, Linking } from "react-native";

// keep-comment: location-task registers its task at import
jest.mock("expo-task-manager", () => ({ defineTask: jest.fn() }));

const mockRequestForeground = jest.mocked(requestForegroundPermissionsAsync);
const mockRequestBackground = jest.mocked(requestBackgroundPermissionsAsync);
const mockGetBackground = jest.mocked(getBackgroundPermissionsAsync);
const mockHasStarted = jest.mocked(hasStartedLocationUpdatesAsync);
const mockStartUpdates = jest.mocked(startLocationUpdatesAsync);
const mockStopUpdates = jest.mocked(stopLocationUpdatesAsync);
const mockWatchPosition = jest.mocked(watchPositionAsync);

jest.mock("expo-location");

const mockIsAvailable = jest.mocked(isLiveLocationAvailable);
const mockStartLive = jest.mocked(startLiveLocation);
const mockStopLive = jest.mocked(stopLiveLocation);
const mockDrainLive = jest.mocked(drainLiveLocation);
const mockAddListener = jest.mocked(addLiveLocationListener);

jest.mock("@/services/live-location");

// AppState under jest has no emit, so the hook's own listener is captured and called.
const appStateListeners: ((next: string) => void)[] = [];

function emitAppState(next: string) {
  for (const listener of appStateListeners) listener(next);
}

const USER = { id: "user-a", email: "a@example.com", username: "a" };

type Tracking = ReturnType<typeof useLocationTracking>;

async function mount(seed?: StoredHikeState) {
  if (seed) await writeHikeState(seed);

  let hook!: Tracking;
  function Probe() {
    hook = useLocationTracking();
    return null;
  }

  const rendered = await renderWithProviders(<Probe />, { initialAtoms: [[userAtom, USER]] });
  // The mount effect recovers, then reads storage into React state.
  await settle();
  await settle();

  return {
    ...rendered,
    // keep-comment: a function, since Babel's object spread would snapshot a getter
    hook: () => hook,
  };
}

beforeEach(async () => {
  setHikeRecoveryAttempted(true);
  mockRequestForeground.mockResolvedValue(permission({ granted: true }));
  mockRequestBackground.mockResolvedValue(permission({ granted: true }));
  mockGetBackground.mockResolvedValue(permission({ granted: true }));
  mockHasStarted.mockResolvedValue(false);
  mockStartUpdates.mockResolvedValue(undefined);
  mockStopUpdates.mockResolvedValue(undefined);
  mockWatchPosition.mockResolvedValue({ remove: jest.fn() });
  mockIsAvailable.mockReturnValue(false);
  mockStartLive.mockResolvedValue(undefined);
  mockStopLive.mockResolvedValue(undefined);
  mockDrainLive.mockResolvedValue([]);
  mockAddListener.mockReturnValue({ remove: jest.fn() });

  appStateListeners.length = 0;
  jest.spyOn(AppState, "addEventListener").mockImplementation((event, handler) => {
    if (event === "change") appStateListeners.push(handler as (next: string) => void);
    return { remove: jest.fn() };
  });
  jest.spyOn(Date, "now").mockReturnValue(NOW);
});

afterEach(() => {
  hideDialog();
});

describe("startTracking", () => {
  describe("permissions", () => {
    it("refuses to record without foreground access", async () => {
      mockRequestForeground.mockResolvedValue(permission({ granted: false }));
      const harness = await mount();

      await act(async () => harness.hook().startTracking());

      expect(harness.store.get(snackbarAtom)).toMatchObject({
        visible: true,
        type: "error",
        message: "Åtkomst till plats nekades.",
      });
      expect(mockStartUpdates).not.toHaveBeenCalled();
      expect(harness.hook().isTracking).toBe(false);
    });

    it("writes nothing to storage when foreground access is refused", async () => {
      mockRequestForeground.mockResolvedValue(permission({ granted: false }));
      const harness = await mount();

      await act(async () => harness.hook().startTracking());

      expect((await readHikeState()).isTracking).toBe(false);
    });

    it("never asks for background access once foreground is refused", async () => {
      mockRequestForeground.mockResolvedValue(permission({ granted: false }));
      const harness = await mount();

      await act(async () => harness.hook().startTracking());

      expect(mockRequestBackground).not.toHaveBeenCalled();
    });

    // keep-comment: iOS never grants "Always" on the first request
    it("starts recording anyway when background access is not granted", async () => {
      mockRequestBackground.mockResolvedValue(permission({ granted: false }));
      const harness = await mount();

      await act(async () => harness.hook().startTracking());

      expect(getDialog()).toMatchObject({
        title: 'Aktivera platsåtkomst "Alltid"',
        message: expect.stringContaining("Inspelningen kan starta nu"),
      });
      expect(harness.hook().isTracking).toBe(true);
      expect(mockStartUpdates).toHaveBeenCalled();
    });

    it("offers to open Settings from that prompt", async () => {
      mockRequestBackground.mockResolvedValue(permission({ granted: false }));
      const openSettings = jest.spyOn(Linking, "openSettings").mockResolvedValue(undefined);
      const harness = await mount();

      await act(async () => harness.hook().startTracking());

      const dialog = getDialog();
      if (!dialog) throw new Error("expected a dialog");
      expect(dialog.actions.map((a) => a.label)).toEqual(["Öppna inställningar", "Fortsätt ändå"]);
      await act(async () => dialog.actions[0]?.onPress?.());
      expect(openSettings).toHaveBeenCalled();
    });

    it("neither asks for background access nor warns again on resume", async () => {
      mockRequestBackground.mockResolvedValue(permission({ granted: false }));
      mockGetBackground.mockResolvedValue(permission({ granted: false }));
      const paused = storedHike({
        hike: {
          segments: [segment({ distance: 400, endTime: NOW - 30_000 })],
          totalDistance: 400,
          totalTime: 30_000,
        },
      });
      const harness = await mount(paused);

      await act(async () => harness.hook().startTracking());

      expect(mockRequestBackground).not.toHaveBeenCalled();
      expect(getDialog()).toBeNull();
      expect(harness.hook().isTracking).toBe(true);
    });

    it("says nothing when both permissions are granted", async () => {
      const harness = await mount();

      await act(async () => harness.hook().startTracking());

      expect(getDialog()).toBeNull();
    });
  });

  describe("the background task", () => {
    it("records with navigation accuracy and no automatic pausing", async () => {
      const harness = await mount();

      await act(async () => harness.hook().startTracking());

      expect(mockStartUpdates).toHaveBeenCalledWith(
        LOCATION_TASK_NAME,
        expect.objectContaining({
          accuracy: 6,
          activityType: 3,
          pausesUpdatesAutomatically: false,
          showsBackgroundLocationIndicator: true,
        }),
      );
    });

    it("runs an Android foreground service so the OS keeps the recording alive", async () => {
      const harness = await mount();

      await act(async () => harness.hook().startTracking());

      expect(mockStartUpdates.mock.calls[0]?.[1]?.foregroundService).toEqual({
        notificationTitle: "Stigvidd",
        notificationBody: "Spelar in vandring...",
      });
    });

    // Starting a second time would double-record every fix.
    it("does not start a task that is already running", async () => {
      mockHasStarted.mockResolvedValue(true);
      const harness = await mount();

      await act(async () => harness.hook().startTracking());

      expect(mockStartUpdates).not.toHaveBeenCalled();
      expect(harness.hook().isTracking).toBe(true);
    });

    it("reports a task that fails to start instead of failing silently", async () => {
      mockStartUpdates.mockRejectedValue(new Error("location services off"));
      const harness = await mount();

      await act(async () => harness.hook().startTracking());

      expect(harness.store.get(snackbarAtom)).toMatchObject({
        visible: true,
        type: "error",
        message: "Något gick fel med inspelningen. Försök igen.",
      });
    });
  });

  describe("the segment it opens", () => {
    it("starts tracking with an empty segment", async () => {
      const harness = await mount();

      await act(async () => harness.hook().startTracking());

      expect(harness.hook().isTracking).toBe(true);
      expect(harness.hook().currentSegment).toMatchObject({ coordinates: [], distance: 0, startTime: NOW });
    });

    // Resuming a paused hike must add a segment, not restart the walk.
    it("keeps the hike recorded so far when resuming", async () => {
      const paused = storedHike({
        hike: { segments: [segment({ endTime: NOW - 30_000 })], totalDistance: 120, totalTime: 30_000 },
      });
      const harness = await mount(paused);

      await act(async () => harness.hook().startTracking());

      expect(harness.hook().hike).toMatchObject({ totalDistance: 120, totalTime: 30_000 });
      expect(harness.hook().hike.segments).toHaveLength(1);
    });

    it("is heard by another screen's tracking, which has no poll running while idle", async () => {
      const hooks: Tracking[] = [];
      function Probe({ index }: { index: number }) {
        hooks[index] = useLocationTracking();
        return null;
      }
      await renderWithProviders(
        <>
          <Probe index={0} />
          <Probe index={1} />
        </>,
      );
      await settle();

      await act(async () => defined(hooks[0], "the first screen").startTracking());

      await waitFor(() => expect(defined(hooks[1], "the second screen").isTracking).toBe(true));
    });

    it("keeps the open segment and its points when another screen already started", async () => {
      const open = segment({ coordinates: [fix(NOW - 5_000)], distance: 12 });
      const harness = await mount(storedHike({ isTracking: true, currentSegment: open }));

      await act(async () => harness.hook().startTracking(RYA));

      const stored = await readHikeState();
      expect(stored.currentSegment).toEqual(open);
      expect(stored.hike.trail).toBeUndefined();
      expect(harness.hook().isTracking).toBe(true);
    });

    describe("a trail walk", () => {
      const ENDED = storedHike({
        hike: {
          segments: [segment({ endTime: NOW })],
          totalDistance: 120,
          totalTime: 1,
          trail: RYA,
          trailEnd: "reached",
        },
      });

      it("stores the walked trail and who started it with a new hike", async () => {
        const harness = await mount();

        await act(async () => harness.hook().startTracking(RYA));

        expect((await readHikeState()).hike).toMatchObject({ trail: RYA, userId: "user-a" });
        expect(harness.hook().hike.trail).toEqual(RYA);
      });

      it("keeps the trail through the next stored write, a pause", async () => {
        const harness = await mount();
        await act(async () => harness.hook().startTracking(RYA));

        await act(async () => harness.hook().stopTracking());

        const { hike } = await readHikeState();
        expect(hike.trail).toEqual(RYA);
        expect(hike.trailEnd).toBeUndefined();
      });

      it("keeps the trail a hike started with when it is resumed", async () => {
        const paused = storedHike({
          hike: { segments: [segment({ endTime: NOW - 30_000 })], totalDistance: 120, totalTime: 30_000, trail: RYA },
        });
        const harness = await mount(paused);

        await act(async () => harness.hook().startTracking());

        expect((await readHikeState()).hike.trail).toEqual(RYA);
      });

      it("leaves a celebrated walk paused, for every screen that shows it", async () => {
        const other = await mount(ENDED);
        const harness = await mount();

        await act(async () => harness.hook().closeTrailEnd());
        await settle();

        expect(harness.hook().isTracking).toBe(false);
        expect(harness.hook().hike.trailEnd).toBe("closed");
        expect(other.hook().hike.trailEnd).toBe("closed");
      });

      it("clears a walk that is already saved when its celebration is closed", async () => {
        const harness = await mount({ ...ENDED, hike: { ...ENDED.hike, autoSave: "saved" } });

        await act(async () => harness.hook().closeTrailEnd());

        expect((await readHikeState()).hike.segments).toEqual([]);
        expect(harness.hook().hike.trail).toBeUndefined();
      });

      it("counts the trail's end as passed when the user walks on, and no longer saves by itself", async () => {
        const harness = await mount({ ...ENDED, hike: { ...ENDED.hike, autoSave: "waiting" } });

        await act(async () => harness.hook().startTracking());

        const { hike } = await readHikeState();
        expect(hike.trailEnd).toBe("passed");
        expect(hike.autoSave).toBeUndefined();
      });

      it("puts back what was cut off when a forgotten walk is taken up again", async () => {
        const cutOff = segment({ startTime: NOW, endTime: NOW + 20_000, distance: 30 });
        const harness = await mount({
          ...ENDED,
          hike: { ...ENDED.hike, trailEnd: undefined, autoSave: "waiting", cutOff },
        });

        await act(async () => harness.hook().startTracking());

        const { hike } = await readHikeState();
        expect(hike.segments).toHaveLength(2);
        expect(hike.totalDistance).toBe(150);
        expect(hike.trailEnd).toBeUndefined();
        expect(hike.cutOff).toBeUndefined();
      });

      it("puts back what was cut off at the trail's end when the user walks on", async () => {
        const cutOff = segment({ startTime: NOW, endTime: NOW + 20_000, distance: 30 });
        const harness = await mount({ ...ENDED, hike: { ...ENDED.hike, cutOff } });

        await act(async () => harness.hook().startTracking());

        const { hike } = await readHikeState();
        expect(hike).toMatchObject({ totalDistance: 150, totalTime: 20_001 });
        expect(hike.segments).toEqual([...ENDED.hike.segments, cutOff]);
        expect(hike.cutOff).toBeUndefined();
      });

      it("records a plain hike without a trail", async () => {
        const harness = await mount();

        await act(async () => harness.hook().startTracking());

        expect((await readHikeState()).hike.trail).toBeUndefined();
      });
    });

    it("starts the live tail empty so the new segment carries no old points", async () => {
      const harness = await mount(
        storedHike({ isTracking: true, currentSegment: segment({ startTime: NOW - 60_000 }) }),
      );
      const onFix = mockWatchPosition.mock.calls[0]?.[1] as (location: unknown) => void;
      await act(async () =>
        onFix({ coords: { latitude: 57.72, longitude: 12.94, accuracy: 5, speed: 1.2 }, timestamp: NOW }),
      );
      expect(harness.hook().liveCoordinates).toHaveLength(1);
      await act(async () => harness.hook().stopTracking());

      await act(async () => harness.hook().startTracking());

      expect(harness.hook().liveCoordinates).toEqual([]);
    });
  });

  describe("on the native engine", () => {
    beforeEach(() => {
      mockIsAvailable.mockReturnValue(true);
    });

    it("starts the engine instead of the expo task", async () => {
      const harness = await mount();

      await act(async () => harness.hook().startTracking());

      expect(mockStartLive).toHaveBeenCalled();
      expect(mockStartUpdates).not.toHaveBeenCalled();
    });

    // Fixes buffered by an earlier session would otherwise land in this segment.
    it("discards buffered fixes before starting", async () => {
      const harness = await mount();

      await act(async () => harness.hook().startTracking());

      expect(mockDrainLive.mock.invocationCallOrder[0]).toBeLessThan(
        defined(mockStartLive.mock.invocationCallOrder[0], "startLive call"),
      );
    });
  });
});

describe("stopTracking", () => {
  async function recording(seg: Segment) {
    const harness = await mount(storedHike({ isTracking: true, currentSegment: seg }));
    return harness;
  }

  it("stops the running task", async () => {
    mockHasStarted.mockResolvedValue(true);
    const harness = await recording(segment());

    await act(async () => harness.hook().stopTracking());

    expect(mockStopUpdates).toHaveBeenCalledWith(LOCATION_TASK_NAME);
  });

  it("does not stop a task that is not running", async () => {
    const harness = await recording(segment());

    await act(async () => harness.hook().stopTracking());

    expect(mockStopUpdates).not.toHaveBeenCalled();
  });

  it("ends the recording", async () => {
    const harness = await recording(segment());

    await act(async () => harness.hook().stopTracking());

    expect(harness.hook().isTracking).toBe(false);
    expect(harness.hook().currentSegment).toBeNull();
  });

  describe("a segment worth keeping", () => {
    const walked = segment({
      distance: MIN_SEGMENT_DISTANCE + 5,
      startTime: NOW - 60_000,
      coordinates: [fix(NOW - 50_000), fix(NOW - 20_000)],
    });

    it("is added to the hike", async () => {
      const harness = await recording(walked);

      await act(async () => harness.hook().stopTracking());

      expect(harness.hook().hike.segments).toHaveLength(1);
      expect(harness.hook().hike.segments[0]).toMatchObject({ endTime: NOW });
    });

    // The saved duration is the span of the fixes, so the timer and the hike agree.
    it("adds the span of its fixes to the total time", async () => {
      const harness = await recording(walked);

      await act(async () => harness.hook().stopTracking());

      expect(harness.hook().hike.totalTime).toBe(30_000);
    });

    // The threshold is inclusive, so a segment exactly at it is kept.
    it("is kept at exactly the minimum distance", async () => {
      const harness = await recording(
        segment({ distance: MIN_SEGMENT_DISTANCE, coordinates: [fix(NOW - 50_000), fix(NOW - 20_000)] }),
      );

      await act(async () => harness.hook().stopTracking());

      expect(harness.hook().hike.segments).toHaveLength(1);
    });

    it("counts no time for a segment with a single fix", async () => {
      const harness = await recording(segment({ distance: MIN_SEGMENT_DISTANCE + 5, coordinates: [fix(NOW - 5_000)] }));

      await act(async () => harness.hook().stopTracking());

      expect(harness.hook().hike.totalTime).toBe(0);
    });
  });

  describe("a segment too short to keep", () => {
    it("is discarded", async () => {
      const harness = await recording(segment({ distance: MIN_SEGMENT_DISTANCE - 1, coordinates: [fix(NOW - 1_000)] }));

      await act(async () => harness.hook().stopTracking());

      expect(harness.hook().hike.segments).toHaveLength(0);
    });

    // The background task already added its distance, which would otherwise stay behind.
    it("gives back the distance the task counted for it", async () => {
      const short = segment({ distance: 4, coordinates: [fix(NOW - 1_000)] });
      const harness = await mount(
        storedHike({
          isTracking: true,
          currentSegment: short,
          hike: { segments: [], totalDistance: 30, totalTime: 0 },
        }),
      );

      await act(async () => harness.hook().stopTracking());

      expect(harness.hook().hike.totalDistance).toBe(26);
    });

    it("never rolls the total distance below zero", async () => {
      const short = segment({ distance: MIN_SEGMENT_DISTANCE - 1, coordinates: [fix(NOW - 1_000)] });
      const harness = await mount(
        storedHike({ isTracking: true, currentSegment: short, hike: { segments: [], totalDistance: 5, totalTime: 0 } }),
      );

      await act(async () => harness.hook().stopTracking());

      expect(harness.hook().hike.totalDistance).toBe(0);
    });
  });

  describe("on the native engine", () => {
    beforeEach(() => {
      mockIsAvailable.mockReturnValue(true);
    });

    // The last buffered fixes belong to the segment being closed.
    it("drains the engine before stopping it", async () => {
      const harness = await recording(segment());
      mockDrainLive.mockClear();

      await act(async () => harness.hook().stopTracking());

      // keep-comment: the pause is announced, and the sync that follows drains the stopped engine once more
      const stopped = defined(mockStopLive.mock.invocationCallOrder[0], "a stop call");
      expect(mockDrainLive.mock.invocationCallOrder.some((order) => order < stopped)).toBe(true);
    });

    it("leaves the expo task alone", async () => {
      mockHasStarted.mockResolvedValue(true);
      const harness = await recording(segment());

      await act(async () => harness.hook().stopTracking());

      expect(mockStopUpdates).not.toHaveBeenCalled();
    });
  });

  it("reports a failure instead of leaving the UI disagreeing with the task", async () => {
    mockHasStarted.mockRejectedValue(new Error("task manager unavailable"));
    const harness = await recording(segment());

    await act(async () => harness.hook().stopTracking());

    expect(harness.store.get(snackbarAtom)).toMatchObject({
      visible: true,
      type: "error",
      message: "Något gick fel med inspelningen. Försök igen.",
    });
  });
});

describe("resetTracking", () => {
  it("wipes the stored hike", async () => {
    const harness = await mount(storedHike({ isTracking: true, currentSegment: segment({ distance: 50 }) }));

    await act(async () => harness.hook().resetTracking());

    await expect(readHikeState()).resolves.toEqual(storedHike());
  });

  it("resets the hike shown to the user", async () => {
    const harness = await mount(
      storedHike({
        isTracking: true,
        currentSegment: segment(),
        hike: { segments: [], totalDistance: 90, totalTime: 1 },
      }),
    );

    await act(async () => harness.hook().resetTracking());

    expect(harness.hook().hike).toEqual({ segments: [], totalDistance: 0, totalTime: 0 });
    expect(harness.hook().isTracking).toBe(false);
    expect(harness.hook().liveCoordinates).toEqual([]);
  });

  it("stops a running task", async () => {
    mockHasStarted.mockResolvedValue(true);
    const harness = await mount(storedHike({ isTracking: true, currentSegment: segment() }));

    await act(async () => harness.hook().resetTracking());

    expect(mockStopUpdates).toHaveBeenCalledWith(LOCATION_TASK_NAME);
  });

  describe("on the native engine", () => {
    beforeEach(() => {
      mockIsAvailable.mockReturnValue(true);
    });

    // Buffered fixes are dropped rather than ingested: this recording is being thrown away.
    it("stops the engine and throws away what it buffered", async () => {
      const harness = await mount(storedHike({ isTracking: true, currentSegment: segment() }));

      await act(async () => harness.hook().resetTracking());

      expect(mockStopLive.mock.invocationCallOrder.at(-1)).toBeLessThan(
        defined(mockDrainLive.mock.invocationCallOrder.at(-1), "a drain call"),
      );
    });
  });

  it("reports a failure", async () => {
    mockHasStarted.mockRejectedValue(new Error("task manager unavailable"));
    const harness = await mount(storedHike({ isTracking: true, currentSegment: segment() }));

    await act(async () => harness.hook().resetTracking());

    expect(harness.store.get(snackbarAtom)).toMatchObject({
      visible: true,
      type: "error",
      message: "Något gick fel med inspelningen. Försök igen.",
    });
  });
});

describe("clearSaved", () => {
  it("is done only when the screen no longer shows the saved hike", async () => {
    const hike = { segments: [segment()], totalDistance: 90, totalTime: 1 };
    const harness = await mount(storedHike({ hike }));
    const read = defined(jest.mocked(AsyncStorage.getItem).getMockImplementation(), "the storage mock");
    const shown = deferred();
    const readLate = (key: string) => shown.promise.then(() => read(key));
    // keep-comment: the first read compares the hikes; the next two are the screen's
    jest
      .mocked(AsyncStorage.getItem)
      .mockImplementationOnce(read)
      .mockImplementationOnce(readLate)
      .mockImplementationOnce(readLate);
    const done = jest.fn();

    await act(async () => void harness.hook().clearSaved(hike).then(done));
    await settle();
    const whileShown = { segments: harness.hook().hike.segments.length, done: done.mock.calls.length };
    await act(async () => shown.resolve());
    await settle();

    expect(whileShown).toEqual({ segments: 1, done: 0 });
    expect(harness.hook().hike.segments).toEqual([]);
    expect(done).toHaveBeenCalled();
  });
});

describe("getActiveTime", () => {
  it("is zero before anything is recorded", async () => {
    const harness = await mount();
    expect(harness.hook().getActiveTime()).toBe(0);
  });

  it("adds up the completed segments", async () => {
    const harness = await mount(
      storedHike({
        hike: {
          segments: [
            segment({ startTime: NOW - 100_000, endTime: NOW - 80_000 }),
            segment({ startTime: NOW - 50_000, endTime: NOW - 40_000 }),
          ],
          totalDistance: 0,
          totalTime: 0,
        },
      }),
    );

    expect(harness.hook().getActiveTime()).toBe(30_000);
  });

  // A stopwatch, not a GPS span: it ticks while the user stands still.
  it("counts the open segment against the wall clock", async () => {
    const harness = await mount(storedHike({ isTracking: true, currentSegment: segment({ startTime: NOW - 15_000 }) }));

    expect(harness.hook().getActiveTime()).toBe(15_000);
  });

  it("adds the open segment to the completed ones", async () => {
    const harness = await mount(
      storedHike({
        isTracking: true,
        currentSegment: segment({ startTime: NOW - 5_000 }),
        hike: {
          segments: [segment({ startTime: NOW - 100_000, endTime: NOW - 80_000 })],
          totalDistance: 0,
          totalTime: 0,
        },
      }),
    );

    expect(harness.hook().getActiveTime()).toBe(25_000);
  });

  // keep-comment: the phone's clock can be corrected during a hike
  it("never counts the open segment backwards", async () => {
    const harness = await mount(storedHike({ isTracking: true, currentSegment: segment({ startTime: NOW + 5_000 }) }));

    expect(harness.hook().getActiveTime()).toBe(0);
  });

  it("never counts a segment backwards", async () => {
    const harness = await mount(
      storedHike({
        hike: {
          segments: [segment({ startTime: NOW, endTime: NOW - 10_000 })],
          totalDistance: 0,
          totalTime: 0,
        },
      }),
    );

    expect(harness.hook().getActiveTime()).toBe(0);
  });

  it("counts a segment with no end time as lasting no time", async () => {
    const harness = await mount(
      storedHike({ hike: { segments: [segment({ startTime: NOW - 10_000 })], totalDistance: 0, totalTime: 0 } }),
    );

    expect(harness.hook().getActiveTime()).toBe(0);
  });
});

describe("staying in step with the background task", () => {
  it("reflects what the task wrote while the app was away", async () => {
    const harness = await mount(storedHike({ isTracking: true, currentSegment: segment({ distance: 5 }) }));

    await writeHikeState(
      storedHike({
        isTracking: true,
        currentSegment: segment({ distance: 250, coordinates: [fix(NOW - 1_000)] }),
        hike: { segments: [], totalDistance: 250, totalTime: 0 },
      }),
    );
    await act(() => emitAppState("active"));
    await waitFor(() => expect(harness.hook().hike.totalDistance).toBe(250));

    expect(harness.hook().currentSegment).toMatchObject({ distance: 250 });
  });

  it("ignores the app going to the background", async () => {
    const harness = await mount(storedHike({ isTracking: true, currentSegment: segment({ distance: 5 }) }));

    await writeHikeState(storedHike({ isTracking: true, currentSegment: segment({ distance: 250 }) }));
    await act(() => emitAppState("background"));
    await settle();

    expect(harness.hook().currentSegment).toMatchObject({ distance: 5 });
  });

  // A recording left running for hours is closed rather than surfaced as still active.
  it("finalizes a hike that has been inactive too long", async () => {
    const stale = segment({
      startTime: NOW - 5 * 60 * 60 * 1000,
      distance: 500,
      coordinates: [fix(NOW - 3 * 60 * 60 * 1000)],
    });
    mockHasStarted.mockResolvedValue(true);

    const harness = await mount(storedHike({ isTracking: true, currentSegment: stale }));

    expect(harness.hook().isTracking).toBe(false);
    expect(harness.hook().hike.segments).toHaveLength(1);
    expect(mockStopUpdates).toHaveBeenCalledWith(LOCATION_TASK_NAME);
  });

  it("leaves a healthy recording running", async () => {
    const fresh = segment({ startTime: NOW - 60_000, distance: 50, coordinates: [fix(NOW - 5_000)] });

    const harness = await mount(storedHike({ isTracking: true, currentSegment: fresh }));

    expect(harness.hook().isTracking).toBe(true);
    expect(mockStopUpdates).not.toHaveBeenCalled();
  });
});

describe("polling while recording", () => {
  // keep-comment: only setInterval is faked; the AsyncStorage mock resolves through setTimeout
  function useTimers() {
    jest.useFakeTimers({
      doNotFake: ["setTimeout", "clearTimeout", "setImmediate", "clearImmediate", "nextTick", "queueMicrotask", "Date"],
    });
  }

  async function tick(ms: number) {
    await act(async () => {
      jest.advanceTimersByTime(ms);
    });
    await settle();
    await settle();
  }

  it("picks up what the task wrote, without any app-state change", async () => {
    useTimers();
    const harness = await mount(storedHike({ isTracking: true, currentSegment: segment({ distance: 5 }) }));

    await writeHikeState(storedHike({ isTracking: true, currentSegment: segment({ distance: 90 }) }));
    await tick(2_000);

    expect(harness.hook().currentSegment).toMatchObject({ distance: 90 });
  });

  it("polls again on the next interval", async () => {
    useTimers();
    const harness = await mount(storedHike({ isTracking: true, currentSegment: segment({ distance: 5 }) }));

    await writeHikeState(storedHike({ isTracking: true, currentSegment: segment({ distance: 90 }) }));
    await tick(2_000);
    await writeHikeState(storedHike({ isTracking: true, currentSegment: segment({ distance: 140 }) }));
    await tick(2_000);

    expect(harness.hook().currentSegment).toMatchObject({ distance: 140 });
  });

  it("never starts polling while idle", async () => {
    useTimers();
    const harness = await mount(storedHike({ isTracking: false, currentSegment: null }));

    await writeHikeState(storedHike({ isTracking: true, currentSegment: segment({ distance: 90 }) }));
    await tick(10_000);

    expect(harness.hook().currentSegment).toBeNull();
  });

  it("stops polling when the recording stops", async () => {
    useTimers();
    const harness = await mount(storedHike({ isTracking: true, currentSegment: segment({ distance: 5 }) }));

    await act(async () => harness.hook().stopTracking());
    await writeHikeState(storedHike({ isTracking: true, currentSegment: segment({ distance: 90 }) }));
    await tick(10_000);

    expect(harness.hook().isTracking).toBe(false);
    expect(harness.hook().currentSegment).toBeNull();
  });
});

it("stops a native engine that still sends after the recording ended", async () => {
  mockIsAvailable.mockReturnValue(true);
  mockDrainLive.mockResolvedValueOnce([{ latitude: 57.72, longitude: 12.94, accuracy: 5, timestamp: NOW }]);

  await mount(storedHike({ isTracking: false }));

  expect(mockStopLive).toHaveBeenCalledTimes(1);
});

describe("the foreground watcher", () => {
  it("does not watch while idle", async () => {
    await mount();
    expect(mockWatchPosition).not.toHaveBeenCalled();
  });

  it("watches at navigation accuracy while recording", async () => {
    await mount(storedHike({ isTracking: true, currentSegment: segment() }));

    expect(mockWatchPosition).toHaveBeenCalledWith(expect.objectContaining({ accuracy: 6 }), expect.any(Function));
  });

  it("appends an accepted fix to the live tail", async () => {
    const harness = await mount(storedHike({ isTracking: true, currentSegment: segment({ startTime: NOW - 60_000 }) }));
    const onFix = mockWatchPosition.mock.calls[0]?.[1] as (location: unknown) => void;

    await act(async () =>
      onFix({ coords: { latitude: 57.72, longitude: 12.94, accuracy: 5, speed: 1.2 }, timestamp: NOW }),
    );

    expect(harness.hook().liveCoordinates).toHaveLength(1);
  });

  it("drops a fix the filter rejects", async () => {
    const harness = await mount(storedHike({ isTracking: true, currentSegment: segment({ startTime: NOW - 60_000 }) }));
    const onFix = mockWatchPosition.mock.calls[0]?.[1] as (location: unknown) => void;

    await act(async () =>
      onFix({ coords: { latitude: 57.72, longitude: 12.94, accuracy: 400, speed: 1.2 }, timestamp: NOW }),
    );

    expect(harness.hook().liveCoordinates).toEqual([]);
  });

  it("survives a watcher that will not start", async () => {
    mockWatchPosition.mockRejectedValue(new Error("no gps"));
    const harness = await mount(storedHike({ isTracking: true, currentSegment: segment() }));

    expect(harness.hook().isTracking).toBe(true);
  });

  describe("on the native engine", () => {
    beforeEach(() => {
      mockIsAvailable.mockReturnValue(true);
    });

    // Running expo-location's watcher too would mean two competing location managers.
    it("listens to the engine rather than starting a second watcher", async () => {
      await mount(storedHike({ isTracking: true, currentSegment: segment() }));

      expect(mockAddListener).toHaveBeenCalled();
      expect(mockWatchPosition).not.toHaveBeenCalled();
    });

    it("appends an accepted fix from the engine", async () => {
      const harness = await mount(
        storedHike({ isTracking: true, currentSegment: segment({ startTime: NOW - 60_000 }) }),
      );
      const onFix = mockAddListener.mock.calls[0]?.[0] as (fix: unknown) => void;

      await act(async () => onFix({ latitude: 57.72, longitude: 12.94, accuracy: 5, timestamp: NOW }));

      expect(harness.hook().liveCoordinates).toHaveLength(1);
    });
  });
});
