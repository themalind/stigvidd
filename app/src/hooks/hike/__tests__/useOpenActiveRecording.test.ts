// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { NOW, segment, storedHike } from "@/test/fixtures/recording";
import { onHikeStateChange, readHikeState } from "@/services/location-task";
import { drainTimers } from "@/test/flush";
import { AWAY_BEFORE_RECORDER_MS, RECORDER_ROUTE, useOpenActiveRecording } from "@/hooks/hike/useOpenActiveRecording";
import { ActiveHike, WalkedTrail } from "@/data/types";
import { renderHook, waitFor } from "@testing-library/react-native";
import { AppState, AppStateStatus } from "react-native";

const mockNavigate = jest.fn();
const mockIsReady = jest.fn();
const mockPathname = jest.fn();
const mockReadHikeState = jest.mocked(readHikeState);
const mockNavigationRef = { isReady: () => mockIsReady() };

jest.mock("expo-router", () => ({
  router: { navigate: (...args: unknown[]) => mockNavigate(...args) },
  useNavigationContainerRef: () => mockNavigationRef,
  usePathname: () => mockPathname(),
}));

jest.mock("@/services/location-task");

const mockOpenRouteBeneath = jest.fn();

jest.mock("@/services/open-route-beneath", () => ({
  ...jest.requireActual("@/services/open-route-beneath"),
  openRouteBeneath: (...args: unknown[]) => {
    mockOpenRouteBeneath(...args);
    return Promise.resolve();
  },
}));

const RYA: WalkedTrail = { identifier: "rya åsar", name: "Rya åsar", stack: "home" };
let clock = NOW;
let onAppState: ((state: AppStateStatus) => void) | null = null;
let onHikeState: () => void = () => undefined;

function recording(isTracking: boolean, trail?: WalkedTrail, trailEnd?: ActiveHike["trailEnd"]) {
  mockReadHikeState.mockResolvedValue(
    storedHike({ isTracking, hike: { segments: [], totalDistance: 0, totalTime: 0, trail, trailEnd } }),
  );
}

// keep-comment: its last saved point is from long before, as when the way from the trail is cut off
function walkEndedAt(trailEndedAt: number, userId?: string) {
  const segments = [segment({ endTime: NOW - AWAY_BEFORE_RECORDER_MS })];
  mockReadHikeState.mockResolvedValue(
    storedHike({
      hike: { segments, totalDistance: 0, totalTime: 0, trail: RYA, trailEnd: "reached", trailEndedAt, userId },
    }),
  );
}

async function mount(signedIn = true) {
  const rendered = await renderHook(() => useOpenActiveRecording(signedIn));
  await drainTimers();
  return rendered;
}

async function leaveFor(ms: number) {
  onAppState?.("background");
  clock += ms;
  onAppState?.("active");
  await drainTimers();
}

beforeEach(() => {
  clock = NOW;
  onAppState = null;
  mockIsReady.mockReturnValue(true);
  mockPathname.mockReturnValue("/");
  recording(true);
  jest.mocked(onHikeStateChange).mockImplementation((listener) => {
    onHikeState = listener;
    return jest.fn();
  });
  jest.spyOn(Date, "now").mockImplementation(() => clock);
  jest.spyOn(AppState, "addEventListener").mockImplementation((_type, listener) => {
    onAppState = listener;
    return { remove: jest.fn() };
  });
});

it("opens the recorder on start while a hike is recording", async () => {
  await mount();

  expect(mockNavigate).toHaveBeenCalledWith(RECORDER_ROUTE, { withAnchor: true });
});

it("opens a walked trail's follow screen, in the tab it was started in, with the trail page beneath", async () => {
  recording(true, RYA);

  await renderHook(() => useOpenActiveRecording(true));
  await waitFor(() => expect(mockOpenRouteBeneath).toHaveBeenCalled());

  expect(mockOpenRouteBeneath).toHaveBeenCalledWith(
    "/(tabs)/(home)/follow/rya%20%C3%A5sar",
    "/(tabs)/(home)/trail/rya%20%C3%A5sar",
    expect.anything(),
    "Walked trail route",
  );
  expect(mockNavigate).not.toHaveBeenCalled();
});

it("opens a walk that ended at its trail's end before the app was started", async () => {
  walkEndedAt(NOW - AWAY_BEFORE_RECORDER_MS);

  await mount();

  expect(mockOpenRouteBeneath).toHaveBeenCalledTimes(1);
});

it("does not open a walk that another user started", async () => {
  walkEndedAt(NOW - 1000, "someone-else");

  await mount();

  expect(mockOpenRouteBeneath).not.toHaveBeenCalled();
});

it("opens a walk that ended during a short trip out", async () => {
  recording(false);
  await mount();
  walkEndedAt(NOW + 500);

  await leaveFor(1_000);

  expect(mockOpenRouteBeneath).toHaveBeenCalledTimes(1);
});

it("opens a walk whose end is stored only after the return from a short trip out", async () => {
  recording(false);
  await mount();
  recording(true, RYA);
  await leaveFor(1_000);
  expect(mockOpenRouteBeneath).not.toHaveBeenCalled();

  walkEndedAt(NOW + 500);
  onHikeState();
  await drainTimers();

  expect(mockOpenRouteBeneath).toHaveBeenCalledTimes(1);
});

it("returns to the screen it left when the walk had ended before a short trip out", async () => {
  recording(false);
  await mount();
  walkEndedAt(NOW - 1);

  await leaveFor(1_000);

  expect(mockOpenRouteBeneath).not.toHaveBeenCalled();
});

it("stays put when a walk ends while the app is in view", async () => {
  recording(false);
  await mount();
  await leaveFor(1_000);

  walkEndedAt(clock + 1);
  onHikeState();
  await drainTimers();

  expect(mockOpenRouteBeneath).not.toHaveBeenCalled();
});

it("leaves a walk alone once its end has been celebrated", async () => {
  recording(false, RYA, "closed");

  await mount();
  await leaveFor(AWAY_BEFORE_RECORDER_MS);

  expect(mockOpenRouteBeneath).not.toHaveBeenCalled();
});

it("stays put when nothing is recording", async () => {
  recording(false);

  await mount();

  expect(mockNavigate).not.toHaveBeenCalled();
});

it("does not stack a second recorder on the one already open", async () => {
  mockPathname.mockReturnValue("/user/create-hike");

  await mount();

  expect(mockNavigate).not.toHaveBeenCalled();
});

it("leaves a signed-out user alone", async () => {
  await mount(false);

  expect(mockNavigate).not.toHaveBeenCalled();
  expect(mockReadHikeState).not.toHaveBeenCalled();
});

it("opens the recorder after a long time away", async () => {
  await mount();
  mockNavigate.mockClear();

  await leaveFor(AWAY_BEFORE_RECORDER_MS);

  expect(mockNavigate).toHaveBeenCalledWith(RECORDER_ROUTE, { withAnchor: true });
});

it("returns to the screen it left after a short trip out", async () => {
  await mount();
  mockNavigate.mockClear();

  await leaveFor(AWAY_BEFORE_RECORDER_MS - 1);

  expect(mockNavigate).not.toHaveBeenCalled();
});

it("waits for the navigator before opening the recorder", async () => {
  mockIsReady.mockReturnValueOnce(false).mockReturnValueOnce(false);

  await mount();

  expect(mockIsReady.mock.calls.length).toBeGreaterThan(2);
  expect(mockNavigate).toHaveBeenCalledTimes(1);
});
