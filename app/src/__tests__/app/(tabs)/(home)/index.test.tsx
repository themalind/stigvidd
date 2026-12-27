// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { deferred } from "@/test/deferred";
import { getPopularTrails } from "@/api/trails";
import { Hike, TrailOverview } from "@/data/types";
import PagerCarouselSkeleton from "@/components/skeletons/pager-carousel-skeleton";
import { LatestHikeState } from "@/hooks/hike/useLatestHike";
import { queryByType } from "@/test/composites";
import { settle } from "@/test/flush";
import { renderWithProviders } from "@/test/render";
import { onlineManager } from "@tanstack/react-query";
import { act, screen, userEvent } from "@testing-library/react-native";
import { ScrollView, StyleSheet } from "react-native";
import HomeScreen from "@/app/(tabs)/(home)/index";

const user = userEvent.setup();

const mockGetPopularTrails = jest.mocked(getPopularTrails);
const mockNavigate = jest.fn();

let mockLocation: { data?: { latitude: number; longitude: number; isFallback: boolean }; isPending: boolean };
let mockLatest: LatestHikeState;

jest.mock("@/api/trails");

jest.mock("@/hooks/location/useUserLocation", () => ({
  useUserLocation: () => mockLocation,
}));

jest.mock("@/hooks/hike/useLatestHike", () => ({
  useLatestHike: () => mockLatest,
}));

// The randomizer fetches the whole trail list; it has a suite of its own.
jest.mock("@/components/home/adventure-card", () => {
  const { View } = jest.requireActual("react-native");
  const ReactActual = jest.requireActual("react");
  return {
    __esModule: true,
    default: () => ReactActual.createElement(View, { testID: "adventure-card" }),
  };
});

const mockContributionProps = jest.fn();
jest.mock("@/components/home/popular-contributions", () => {
  const { View } = jest.requireActual("react-native");
  const ReactActual = jest.requireActual("react");
  return {
    __esModule: true,
    default: (props: unknown) => {
      mockContributionProps(props);
      return ReactActual.createElement(View, { testID: "home-contributions" });
    },
  };
});

// keep-comment: the destinations row has a suite of its own
jest.mock("@/components/home/nearby-areas", () => {
  const { View } = jest.requireActual("react-native");
  const ReactActual = jest.requireActual("react");
  return {
    __esModule: true,
    default: () => ReactActual.createElement(View, { testID: "home-areas" }),
  };
});

// The banner's own two queries would reach the network; it has a suite of its own.
jest.mock("@/hooks/location/useWeather", () => ({ useWeather: () => ({ data: undefined }) }));
jest.mock("@/hooks/location/useCityName", () => ({ useCityName: () => ({ data: "Borås", isPending: false }) }));

jest.mock("@/hooks/useOpenTabStart", () => ({ useOpenTabStart: () => jest.fn() }));

jest.mock("expo-router", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { useEffect } = require("react");
  return {
    useFocusEffect: (callback: () => void) => useEffect(callback, [callback]),
    useRouter: () => ({ navigate: mockNavigate, back: jest.fn() }),
    router: { navigate: (...args: unknown[]) => mockNavigate(...args) },
  };
});

// Borås city hall, which useUserLocation hands out when there is no permission or fix.
const FALLBACK = { latitude: 57.721, longitude: 12.94, isFallback: true };
const HERE = { latitude: 57.65, longitude: 13.02, isFallback: false };

const TRAILS: TrailOverview[] = [
  { identifier: "trail-1", name: "Skogsleden", trailLength: 4.2, averageRating: 4 },
  { identifier: "trail-2", name: "Sjöleden", trailLength: 7.5, averageRating: 3 },
];

const HIKE = {
  identifier: "hike-1",
  name: "Kvällspromenad",
  hikeLength: 3.2,
  duration: 3_600_000,
  createdAt: "2026-09-01T18:00:00Z",
  coordinates: JSON.stringify([
    { latitude: 57.72, longitude: 12.94 },
    { latitude: 57.73, longitude: 12.95 },
  ]),
} as unknown as Hike;

function show() {
  return renderWithProviders(<HomeScreen />);
}

async function showLoaded() {
  await show();
  await screen.findByText("Skogsleden");
}

beforeEach(() => {
  mockLocation = { data: HERE, isPending: false };
  mockLatest = { kind: "signedOut" };
  mockGetPopularTrails.mockResolvedValue(TRAILS);
});

it("ranks the popular trails around the user's position", async () => {
  await showLoaded();

  expect(mockGetPopularTrails).toHaveBeenCalledWith(HERE.latitude, HERE.longitude);
  expect(screen.getByText("Populära promenader nära dig")).toBeOnTheScreen();
});

it("hands the shared walks the same rounded position", async () => {
  mockLocation = { data: { latitude: 57.6512, longitude: 13.0211, isFallback: false }, isPending: false };
  await show();

  expect(mockContributionProps).toHaveBeenLastCalledWith({ latitude: 57.65, longitude: 13.02, enabled: true });
});

it("never hands the shared walks the Borås fallback", async () => {
  mockLocation = { data: FALLBACK, isPending: false };
  await show();
  await settle();

  expect(mockContributionProps).toHaveBeenLastCalledWith({ latitude: undefined, longitude: undefined, enabled: true });
});

it("holds the shared walks back while the position is resolving", async () => {
  mockLocation = { data: undefined, isPending: true };
  await show();
  await settle();

  expect(mockContributionProps).toHaveBeenLastCalledWith({ latitude: undefined, longitude: undefined, enabled: false });
});

it("asks once for a position that only drifts a few metres", async () => {
  mockLocation = { data: { latitude: 57.6512, longitude: 13.0211, isFallback: false }, isPending: false };
  const { rerender } = await show();
  await screen.findByText("Skogsleden");

  mockLocation = { data: { latitude: 57.6538, longitude: 13.0189, isFallback: false }, isPending: false };
  await rerender(<HomeScreen />);
  await settle();

  expect(mockGetPopularTrails).toHaveBeenCalledTimes(1);
  expect(mockGetPopularTrails).toHaveBeenCalledWith(57.65, 13.02);
});

// The Borås fallback is not the user's position, so it is never sent as one.
it("never sends the Borås fallback to the API", async () => {
  mockLocation = { data: FALLBACK, isPending: false };
  await showLoaded();

  expect(mockGetPopularTrails).toHaveBeenCalledWith(undefined, undefined);
  expect(screen.getByText("Populära promenader")).toBeOnTheScreen();
  expect(screen.queryByText("Populära promenader nära dig")).not.toBeOnTheScreen();
});

// Asking before the position lands would fetch twice and rank the first answer by nothing.
it("waits for the position before it asks", async () => {
  mockLocation = { isPending: true };
  await show();
  await settle();

  expect(mockGetPopularTrails).not.toHaveBeenCalled();
});

it("holds the carousel's place until the trails arrive", async () => {
  const response = deferred<TrailOverview[]>();
  mockGetPopularTrails.mockReturnValue(response.promise);
  await show();
  await settle();

  expect(screen.queryByText("Skogsleden")).not.toBeOnTheScreen();
  // The placeholder is what keeps the cards below from jumping when the trails land.
  expect(queryByType(PagerCarouselSkeleton)).not.toBeNull();

  response.resolve(TRAILS);
  expect(await screen.findByText("Skogsleden")).toBeOnTheScreen();
  expect(screen.getByText("Sjöleden")).toBeOnTheScreen();
  expect(queryByType(PagerCarouselSkeleton)).toBeNull();
});

it("says the trails could not be loaded instead of holding the skeleton", async () => {
  mockGetPopularTrails.mockRejectedValue(new Error("nätverket"));
  await show();
  await screen.findByTestId("home-popular-error");

  expect(screen.getByText("Kunde inte hämta promenaderna just nu.")).toBeOnTheScreen();
  expect(queryByType(PagerCarouselSkeleton)).toBeNull();
});

it("loads the trails again when the user retries", async () => {
  mockGetPopularTrails.mockRejectedValueOnce(new Error("nätverket"));
  await show();
  await screen.findByTestId("home-popular-error");

  await user.press(screen.getByText("Försök igen"));
  await screen.findByText("Skogsleden");

  expect(screen.queryByTestId("home-popular-error")).not.toBeOnTheScreen();
  expect(mockGetPopularTrails).toHaveBeenCalledTimes(2);
});

// The offline banner says why; a heading over a skeleton or a retry would promise what cannot come.
it("leaves the popular walks out while offline with nothing cached", async () => {
  onlineManager.setOnline(false);
  mockGetPopularTrails.mockRejectedValue(new TypeError("Network request failed"));
  await show();
  await settle();

  expect(screen.queryByTestId("home-popular")).not.toBeOnTheScreen();
  expect(queryByType(PagerCarouselSkeleton)).toBeNull();
  expect(screen.queryByTestId("home-popular-error")).not.toBeOnTheScreen();
});

it("keeps the cached popular walks while offline", async () => {
  await showLoaded();

  await act(async () => onlineManager.setOnline(false));

  expect(screen.getByText("Skogsleden")).toBeOnTheScreen();
});

it("loads the trails on its own once the connection is back", async () => {
  onlineManager.setOnline(false);
  mockGetPopularTrails.mockRejectedValueOnce(new TypeError("Network request failed"));
  await show();
  await settle();

  await act(async () => onlineManager.setOnline(true));
  await screen.findByText("Skogsleden");

  expect(screen.getByTestId("home-popular")).toBeOnTheScreen();
});

// A retry offline would fail again; the reconnect refetches the failed query by itself.
it("drops the retry once the connection is gone", async () => {
  mockGetPopularTrails.mockRejectedValueOnce(new Error("nätverket"));
  await show();
  await screen.findByTestId("home-popular-error");

  await act(async () => onlineManager.setOnline(false));

  expect(screen.queryByTestId("home-popular-error")).not.toBeOnTheScreen();
});

// One personal card at a time: the pitch for a user with no walks, the walk otherwise.
it("pitches recording to a signed-out visitor", async () => {
  await showLoaded();

  expect(screen.getByText("Din nästa promenad börjar här")).toBeOnTheScreen();
  expect(screen.getByText("Logga in")).toBeOnTheScreen();
  expect(screen.queryByText("Din senaste promenad")).not.toBeOnTheScreen();
});

it("pitches the first walk to a signed-in user who has none", async () => {
  mockLatest = { kind: "empty" };
  await showLoaded();

  expect(screen.getByText("Redo för din första promenad?")).toBeOnTheScreen();
  expect(screen.getByText("Spela in en promenad")).toBeOnTheScreen();
});

it("shows the latest walk instead once there is one", async () => {
  mockLatest = { kind: "hike", hike: HIKE };
  await showLoaded();

  expect(screen.getByText("Din senaste promenad")).toBeOnTheScreen();
  expect(screen.getByText("Kvällspromenad")).toBeOnTheScreen();
  expect(screen.queryByText("Din nästa promenad börjar här")).not.toBeOnTheScreen();
  expect(screen.queryByText("Redo för din första promenad?")).not.toBeOnTheScreen();
});

// The skeleton holds the card's slot under the heading so a late card does not shift the page.
it("holds the walk's place, heading and all, while it is still loading", async () => {
  mockLatest = { kind: "loading" };
  await showLoaded();

  expect(screen.getByText("Din senaste promenad")).toBeOnTheScreen();
  expect(screen.queryByText("Kvällspromenad")).not.toBeOnTheScreen();
  expect(screen.queryByText("Din nästa promenad börjar här")).not.toBeOnTheScreen();
});

it("leaves the walk out while offline instead of holding the skeleton", async () => {
  mockLatest = { kind: "offline" };
  await showLoaded();

  expect(screen.queryByText("Din senaste promenad")).not.toBeOnTheScreen();
  expect(screen.queryByText("Din nästa promenad börjar här")).not.toBeOnTheScreen();
});

it("offers a retry when the walk could not be loaded", async () => {
  const retry = jest.fn();
  mockLatest = { kind: "error", retry };
  await showLoaded();

  expect(screen.getByTestId("home-latest-error")).toBeOnTheScreen();
  expect(screen.getByText("Kunde inte hämta din senaste promenad just nu.")).toBeOnTheScreen();
  await user.press(screen.getByText("Försök igen"));
  expect(retry).toHaveBeenCalledTimes(1);
});

it("leaves the nature guide to the trail pages", async () => {
  await showLoaded();

  expect(screen.queryByTestId("home-guide-card")).not.toBeOnTheScreen();
  expect(screen.queryByText("Naturguide")).not.toBeOnTheScreen();
});

it("starts at the top when the tab comes into view", async () => {
  const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo").mockImplementation(() => {});
  await showLoaded();

  expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: false });
});

it("does not bounce, so the hero stays against the status bar", async () => {
  await showLoaded();

  expect(screen.getByTestId("home-scroll")).toHaveProp("bounces", false);
});

it("fills the screen and spaces its sections evenly", async () => {
  await showLoaded();

  expect(StyleSheet.flatten(screen.getByTestId("home-scroll").props.contentContainerStyle)).toMatchObject({
    flexGrow: 1,
    gap: 16,
  });
});

// keep-comment: the latest walk keeps the destinations list and the shared-walks row apart
it("orders popular trails, destinations, latest walk, shared walks, and the randomizer last", async () => {
  mockLatest = { kind: "error", retry: jest.fn() };
  await showLoaded();

  // keep-comment: the rendered tree, not the JSX children: the cards are given no testID props, so theirs exist only once they render
  const scroll = screen.getByTestId("home-scroll");
  const order = scroll.queryAll((node) => typeof node.props.testID === "string").map((node) => node.props.testID);

  const areas = order.indexOf("home-areas");
  expect(areas).toBeGreaterThan(order.indexOf("home-popular"));
  const latestWalk = order.indexOf("home-latest-error");
  expect(latestWalk).toBeGreaterThan(areas);
  expect(order.indexOf("home-contributions")).toBeGreaterThan(latestWalk);
  expect(order.at(-1)).toBe("adventure-card");
});
