// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { RYA } from "@/test/fixtures/trail";
import RecordingBar from "@/components/hike/recording-bar";
import { AppDarkTheme, AppDefaultTheme } from "@/constants/theme";
import { ActiveHike } from "@/data/types";
import { RECORDER_ROUTE } from "@/hooks/hike/useOpenActiveRecording";
import { drainTimers, settle } from "@/test/flush";
import { renderWithProviders } from "@/test/render";
import { act, screen, userEvent } from "@testing-library/react-native";

const user = userEvent.setup();

const mockNavigate = jest.fn();
const mockPathname = jest.fn();
const mockReadHikeState = jest.fn();

const mockSegments = jest.fn();

jest.mock("expo-router", () => ({
  router: { navigate: (...args: unknown[]) => mockNavigate(...args) },
  usePathname: () => mockPathname(),
  useSegments: () => mockSegments(),
  useNavigationContainerRef: () => ({ isReady: () => true }),
}));

// keep-comment: the trail bar has its own suite; here it only shows which walk it was given
jest.mock("@/components/hike/trail-walk-bar", () => {
  const { Text } = jest.requireActual("react-native");
  const ReactActual = jest.requireActual("react");
  return {
    __esModule: true,
    default: ({ trail, status, walk }: { trail: { name: string }; status: string; walk: unknown[] }) =>
      ReactActual.createElement(Text, { testID: "trail-walk-bar" }, `${trail.name}|${status}|${walk.length}`),
  };
});

const mockStoreTrailGoal = jest.fn();
jest.mock("@/hooks/trail/useStoreTrailGoal", () => ({
  useStoreTrailGoal: (identifier: string | undefined) => mockStoreTrailGoal(identifier),
}));

const mockHikeStateListeners = new Set<() => void>();

jest.mock("@/services/location-task", () => ({
  readHikeState: () => mockReadHikeState(),
  onHikeStateChange: (listener: () => void) => {
    mockHikeStateListeners.add(listener);
    return () => mockHikeStateListeners.delete(listener);
  },
}));

const SEGMENT = { coordinates: [], distance: 1200, startTime: 0, endTime: 1000 };

function stored({
  isTracking = false,
  segments = 0,
  totalDistance = 0,
  trail,
  trailEnd,
  userId,
}: { isTracking?: boolean; segments?: number } & Partial<
  Pick<ActiveHike, "totalDistance" | "trail" | "trailEnd" | "userId">
> = {}) {
  mockReadHikeState.mockResolvedValue({
    isTracking,
    currentSegment: isTracking ? { coordinates: [], distance: 0, startTime: 0 } : null,
    hike: {
      segments: Array.from({ length: segments }, () => SEGMENT),
      totalDistance,
      totalTime: 0,
      trail,
      trailEnd,
      userId,
    },
  });
}

async function show({ signedIn = true, theme = AppDefaultTheme } = {}) {
  const rendered = await renderWithProviders(<RecordingBar signedIn={signedIn} />, { theme });
  await drainTimers();
  return rendered;
}

beforeEach(() => {
  mockPathname.mockReturnValue("/");
  mockSegments.mockReturnValue(["(tabs)", "(home)"]);
});

describe("a trail walk", () => {
  it("shows the trail's bar instead of the recording's", async () => {
    stored({ isTracking: true, totalDistance: 900, trail: RYA });

    await renderWithProviders(<RecordingBar signedIn />);
    await screen.findByTestId("trail-walk-bar");

    expect(screen.getByTestId("trail-walk-bar").props.children).toBe("Rya åsar|recording|1");
    expect(screen.queryByTestId("recording-bar")).not.toBeOnTheScreen();
  });

  it("hands the bar the walk so far, one line per segment", async () => {
    stored({ isTracking: true, segments: 2, totalDistance: 900, trail: RYA });

    await renderWithProviders(<RecordingBar signedIn />);
    await screen.findByTestId("trail-walk-bar");

    expect(screen.getByTestId("trail-walk-bar").props.children).toBe("Rya åsar|recording|3");
  });

  it.each([
    { trailEnd: "reached" as const, status: "ended" },
    { trailEnd: "closed" as const, status: "ended" },
    { trailEnd: "passed" as const, status: "paused" },
  ])("is $status when the trail's end is $trailEnd", async ({ trailEnd, status }) => {
    stored({ segments: 1, trail: RYA, trailEnd });

    await renderWithProviders(<RecordingBar signedIn />);

    expect((await screen.findByTestId("trail-walk-bar")).props.children).toBe(`Rya åsar|${status}|1`);
  });

  it("is not there on the walked trail's own follow screen", async () => {
    stored({ isTracking: true, totalDistance: 900, trail: RYA });
    mockPathname.mockReturnValue("/follow/rya");
    mockSegments.mockReturnValue(["(tabs)", "(map)", "follow", "[identifier]"]);

    await renderWithProviders(<RecordingBar signedIn />);
    await settle();

    expect(screen.queryByTestId("trail-walk-bar")).not.toBeOnTheScreen();
  });

  it("stores the trail's goal while recording, also on the screen where the bar is hidden", async () => {
    stored({ isTracking: true, trail: RYA });
    mockPathname.mockReturnValue("/follow/rya");
    mockSegments.mockReturnValue(["(tabs)", "(map)", "follow", "[identifier]"]);

    await show();

    expect(mockStoreTrailGoal).toHaveBeenLastCalledWith(RYA);
  });

  it("stores no goal for a walk that another user started", async () => {
    stored({ isTracking: true, trail: RYA, userId: "someone-else" });

    await renderWithProviders(<RecordingBar signedIn />);
    await settle();

    expect(screen.getByTestId("trail-walk-bar")).toBeOnTheScreen();
    expect(mockStoreTrailGoal.mock.calls.every(([trail]) => trail === undefined)).toBe(true);
  });

  it("stores no goal for a paused walk", async () => {
    stored({ segments: 1, trail: RYA });

    await show();

    expect(mockStoreTrailGoal).toHaveBeenLastCalledWith(undefined);
  });

  it("is there on the same trail's follow screen in another tab", async () => {
    stored({ isTracking: true, totalDistance: 900, trail: RYA });
    mockPathname.mockReturnValue("/follow/rya");
    mockSegments.mockReturnValue(["(tabs)", "(home)", "follow", "[identifier]"]);

    await renderWithProviders(<RecordingBar signedIn />);
    expect(await screen.findByTestId("trail-walk-bar")).toBeOnTheScreen();
  });
});

it("shows the distance while a hike is recording", async () => {
  stored({ isTracking: true, totalDistance: 2412 });

  await show();

  expect(screen.getByText("Spelar in")).toBeOnTheScreen();
  expect(screen.getByText("2.41 km")).toBeOnTheScreen();
});

it("says a hike with walked segments is paused", async () => {
  stored({ segments: 1, totalDistance: 1200 });

  await show();

  expect(screen.getByText("Pausad")).toBeOnTheScreen();
  expect(screen.getByText("1.20 km")).toBeOnTheScreen();
});

it("goes away as soon as the saved hike is cleared, not on the next poll", async () => {
  stored({ segments: 1, totalDistance: 1200 });
  await show();
  expect(screen.getByTestId("recording-bar")).toBeOnTheScreen();

  stored();
  await act(async () => mockHikeStateListeners.forEach((listener) => listener()));

  expect(screen.queryByTestId("recording-bar")).not.toBeOnTheScreen();
});

it("is not there without a hike in progress", async () => {
  stored();

  await show();

  expect(screen.queryByTestId("recording-bar")).not.toBeOnTheScreen();
});

it("is not there on the recorder itself", async () => {
  stored({ isTracking: true, totalDistance: 500 });
  mockPathname.mockReturnValue("/user/create-hike");

  await show();

  expect(screen.queryByTestId("recording-bar")).not.toBeOnTheScreen();
});

it("reads nothing for a signed-out user", async () => {
  stored({ isTracking: true });

  await show({ signedIn: false });

  expect(mockReadHikeState).not.toHaveBeenCalled();
  expect(screen.queryByTestId("recording-bar")).not.toBeOnTheScreen();
});

it("opens the recorder with the profile page beneath it", async () => {
  stored({ isTracking: true, totalDistance: 500 });
  await show();

  await user.press(screen.getByRole("button", { name: "Öppna inspelningen" }));

  expect(mockNavigate).toHaveBeenCalledWith(RECORDER_ROUTE, { withAnchor: true });
});

it("names its action for screen readers", async () => {
  stored({ isTracking: true });

  await show();

  expect(screen.getByTestId("recording-bar")).toHaveProp("accessibilityLabel", "Öppna inspelningen");
  expect(screen.getByTestId("recording-bar")).toHaveProp("accessibilityRole", "button");
});

it("takes the theme's primary colours, in dark mode too", async () => {
  stored({ isTracking: true, totalDistance: 500 });

  await show({ theme: AppDarkTheme });

  expect(screen.getByTestId("recording-bar")).toHaveStyle({ backgroundColor: AppDarkTheme.colors.primary });
  expect(screen.getByText("Spelar in")).toHaveStyle({ color: AppDarkTheme.colors.onPrimary });
});
