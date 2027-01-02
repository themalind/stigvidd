// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { trailObstacle } from "@/test/fixtures/trail";
import { getTrailObstaclesByTrailIdentifier } from "@/api/trail-obstacles";
import { getCoordinatesByTrailIdentifier } from "@/api/trails";
import { drainTimers } from "@/test/flush";
import TrailFollowScreen from "@/components/map/trail-follow-screen";
import { WalkedTrail } from "@/data/types";
import { HikeInProgress } from "@/hooks/hike/useHikeInProgress";
import { renderWithProviders } from "@/test/render";
import { act, screen, waitFor } from "@testing-library/react-native";

const mockGetCoordinates = jest.mocked(getCoordinatesByTrailIdentifier);
const mockGetObstacles = jest.mocked(getTrailObstaclesByTrailIdentifier);

jest.mock("@/api/trails");

jest.mock("@/api/trail-obstacles");

jest.mock("@/hooks/trail/useTrailCard", () => ({
  useTrailCard: () =>
    mockCardLoading ? { card: null, isLoading: true } : { card: { name: "Kvarnstigen" }, isLoading: false },
}));

let mockCardLoading = false;
let mockAchievementsEnabled = false;
let mockInProgress: HikeInProgress = null;

let mockStart: string | undefined;
let mockAutoStart: (() => void) | undefined;
const mockSetParams = jest.fn();
jest.mock("expo-router", () => ({
  useIsFocused: () => true,
  useLocalSearchParams: () => ({ identifier: "trail-1", start: mockStart }),
  router: { setParams: (...args: unknown[]) => mockSetParams(...args) },
}));

jest.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ isAuthenticated: true }),
}));

jest.mock("@/hooks/achievements/useAchievementsEnabled", () => ({
  useAchievementsEnabled: () => mockAchievementsEnabled,
}));

jest.mock("@/hooks/hike/useHikeInProgress", () => ({
  useHikeInProgress: () => mockInProgress,
}));

jest.mock("@/components/trail/walk/trail-walk-follow", () => {
  const { Text } = jest.requireActual("react-native");
  const ReactActual = jest.requireActual("react");
  return {
    __esModule: true,
    default: ({ trail, onAutoStart }: { trail: WalkedTrail; onAutoStart?: () => void }) => {
      mockAutoStart = onAutoStart;
      return ReactActual.createElement(
        Text,
        { testID: "trail-walk-follow" },
        `${trail.identifier}|${trail.name}|${trail.stack}`,
      );
    },
  };
});

jest.mock("@/components/map/route-follow-view", () => {
  const { Text } = jest.requireActual("react-native");
  const ReactActual = jest.requireActual("react");
  return {
    __esModule: true,
    default: ({
      path,
      isLoading,
      errorMessage,
      obstacles,
    }: {
      path: unknown[];
      isLoading: boolean;
      errorMessage?: string;
      obstacles?: { trailIdentifier: string; items: { identifier: string }[] };
    }) =>
      ReactActual.createElement(
        ReactActual.Fragment,
        null,
        ReactActual.createElement(
          Text,
          { testID: "route-follow-view" },
          `${path.length}|${isLoading ? "loading" : "idle"}|${errorMessage ?? ""}`,
        ),
        ReactActual.createElement(
          Text,
          { testID: "route-follow-obstacles" },
          `${obstacles?.trailIdentifier}:${obstacles?.items.map((o) => o.identifier).join(",")}`,
        ),
      ),
  };
});

function view() {
  return screen.getByTestId("route-follow-view").props.children as string;
}

beforeEach(() => {
  mockGetObstacles.mockResolvedValue([]);
  mockCardLoading = false;
  mockAchievementsEnabled = false;
  mockInProgress = null;
  mockStart = undefined;
  mockAutoStart = undefined;
});

const ROUTE = JSON.stringify([
  { latitude: 57.7, longitude: 12.9 },
  { latitude: 57.71, longitude: 12.91 },
]);

function walking(trail: WalkedTrail): HikeInProgress {
  return { status: "recording", distance: 1200, trail, walk: [] };
}

describe("Gå leden", () => {
  beforeEach(() => {
    mockGetCoordinates.mockResolvedValue({ coordinates: ROUTE });
  });

  it("starts by itself once when opened from the trail page's button, and waits when opened from the map", async () => {
    mockAchievementsEnabled = true;
    const { rerender } = await renderWithProviders(<TrailFollowScreen stack="map" />);
    expect(screen.getByTestId("trail-walk-follow")).toBeOnTheScreen();
    expect(mockAutoStart).toBeUndefined();

    mockStart = "1";
    await rerender(<TrailFollowScreen key="from the button" stack="map" />);
    mockAutoStart?.();

    expect(mockSetParams).toHaveBeenCalledWith({ start: undefined });
  });

  it("is the screen of a walk of this trail started in this tab", async () => {
    mockInProgress = walking({ identifier: "trail-1", name: "Kvarnstigen", stack: "map" });

    await renderWithProviders(<TrailFollowScreen stack="map" />);

    expect(screen.getByTestId("trail-walk-follow").props.children).toBe("trail-1|Kvarnstigen|map");
  });

  it("leaves a walk started in another tab to that tab, and shows the plain map here", async () => {
    mockInProgress = walking({ identifier: "trail-1", name: "Kvarnstigen", stack: "home" });

    await renderWithProviders(<TrailFollowScreen stack="map" />);
    await waitFor(() => expect(view()).toBe("2|idle|"));

    expect(screen.queryByTestId("trail-walk-follow")).not.toBeOnTheScreen();
  });

  it("leaves a walk of another trail alone", async () => {
    mockInProgress = walking({ identifier: "trail-2", name: "Rya åsar", stack: "map" });
    mockAchievementsEnabled = true;

    await renderWithProviders(<TrailFollowScreen stack="map" />);
    await waitFor(() => expect(view()).toBe("2|idle|"));

    expect(screen.queryByTestId("trail-walk-follow")).not.toBeOnTheScreen();
  });

  it("can be started with achievements on and nothing recording", async () => {
    mockAchievementsEnabled = true;

    await renderWithProviders(<TrailFollowScreen stack="trails" />);

    expect(screen.getByTestId("trail-walk-follow").props.children).toBe("trail-1|Kvarnstigen|trails");
  });

  it("builds no other map while the trail's name is read", async () => {
    mockAchievementsEnabled = true;
    mockCardLoading = true;

    const { rerender } = await renderWithProviders(<TrailFollowScreen stack="trails" />);
    expect(screen.queryByTestId("route-follow-view")).not.toBeOnTheScreen();

    mockCardLoading = false;
    await rerender(<TrailFollowScreen stack="trails" />);
    expect(screen.getByTestId("trail-walk-follow")).toBeOnTheScreen();
  });

  it("is not offered with achievements off", async () => {
    await renderWithProviders(<TrailFollowScreen stack="map" />);
    await waitFor(() => expect(view()).toBe("2|idle|"));

    expect(screen.queryByTestId("trail-walk-follow")).not.toBeOnTheScreen();
  });

  it("does not start a walk over a plain recording", async () => {
    mockInProgress = { status: "paused", distance: 300, walk: [] };
    mockAchievementsEnabled = true;

    await renderWithProviders(<TrailFollowScreen stack="map" />);
    await waitFor(() => expect(view()).toBe("2|idle|"));

    expect(screen.queryByTestId("trail-walk-follow")).not.toBeOnTheScreen();
  });
});

it("says the map data could not be loaded when the route request fails", async () => {
  mockGetCoordinates.mockRejectedValue(new Error("nätverket"));

  await renderWithProviders(<TrailFollowScreen stack="map" />);
  await waitFor(() => expect(view().startsWith("0|idle")).toBeTruthy());

  expect(view()).toBe("0|idle|Kunde inte ladda kartdata");
});

it("says the map data could not be loaded when the route has nothing to draw", async () => {
  mockGetCoordinates.mockResolvedValue({ coordinates: "[]" });

  await renderWithProviders(<TrailFollowScreen stack="map" />);
  await waitFor(() => expect(view().startsWith("0|idle")).toBeTruthy());

  expect(view()).toBe("0|idle|Kunde inte ladda kartdata");
});

it("draws the route without a message when it loads", async () => {
  mockGetCoordinates.mockResolvedValue({
    coordinates: JSON.stringify([
      { latitude: 57.7, longitude: 12.9 },
      { latitude: 57.71, longitude: 12.91 },
    ]),
  });

  await renderWithProviders(<TrailFollowScreen stack="map" />);
  await waitFor(() => expect(view().includes("idle")).toBeTruthy());

  expect(view()).toBe("2|idle|");
});

it("keeps the route without a message when a later refetch fails", async () => {
  mockGetCoordinates.mockResolvedValue({
    coordinates: JSON.stringify([
      { latitude: 57.7, longitude: 12.9 },
      { latitude: 57.71, longitude: 12.91 },
    ]),
  });
  const { queryClient } = await renderWithProviders(<TrailFollowScreen stack="map" />);
  await waitFor(() => expect(view()).toBe("2|idle|"));
  mockGetCoordinates.mockRejectedValue(new TypeError("Network request failed"));
  await act(async () => {
    await queryClient.refetchQueries();
  });
  // Gives an error screen every tick it would need to replace the content. keep-comment: react-query notifies on a timer
  await drainTimers();

  expect(view()).toBe("2|idle|");
});

function shownObstacles() {
  return screen.getByTestId("route-follow-obstacles").props.children as string;
}

it("hands this trail's obstacles to the map", async () => {
  mockGetCoordinates.mockResolvedValue({ coordinates: "[]" });
  mockGetObstacles.mockResolvedValue([trailObstacle({ identifier: "o1" }), trailObstacle({ identifier: "o2" })]);

  await renderWithProviders(<TrailFollowScreen stack="map" />);
  await waitFor(() => expect(shownObstacles().endsWith("o1,o2")).toBeTruthy());

  expect(mockGetObstacles).toHaveBeenCalledWith("trail-1");
  expect(shownObstacles()).toBe("trail-1:o1,o2");
});

it("draws the route while the obstacles are still loading", async () => {
  mockGetCoordinates.mockResolvedValue({
    coordinates: JSON.stringify([
      { latitude: 57.7, longitude: 12.9 },
      { latitude: 57.71, longitude: 12.91 },
    ]),
  });
  mockGetObstacles.mockReturnValue(new Promise(() => {}));

  await renderWithProviders(<TrailFollowScreen stack="map" />);
  await waitFor(() => expect(view()).toBe("2|idle|"));

  expect(shownObstacles()).toBe("trail-1:");
});
