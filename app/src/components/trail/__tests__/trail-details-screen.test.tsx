// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import TrailDetailsScreen from "@/components/trail/trail-details-screen";
import { Trail } from "@/data/types";
import { flushUntil, flushUntilGone, settle } from "@/test/flush";
import { stubMeasureInWindow } from "@/test/measure";
import { renderWithProviders } from "@/test/render";
import { scrollTo } from "@/test/scroll";
import { SCREEN_PADDING } from "@/constants/constants";
import { defined } from "@/test/defined";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { ScrollView } from "react-native";

const mockGetTrail = jest.fn();
const mockGetObstacles = jest.fn();
const mockGetCoordinates = jest.fn();
const mockNavigate = jest.fn();

jest.mock("@/api/trails", () => ({
  getTrailByIdentifier: (...args: unknown[]) => mockGetTrail(...args),
  getCoordinatesByTrailIdentifier: (...args: unknown[]) => mockGetCoordinates(...args),
}));

jest.mock("@/api/trail-obstacles", () => ({
  getTrailObstaclesByTrailIdentifier: (...args: unknown[]) => mockGetObstacles(...args),
}));

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ identifier: "trail-1" }),
  useRouter: () => ({ navigate: (...args: unknown[]) => mockNavigate(...args), back: jest.fn() }),
  router: { back: jest.fn() },
}));

// The screen composes parts that each have their own suite or queries, so they are stood in for here.
jest.mock("@/components/trail/image-gallery", () => "ImageGallery");
jest.mock("@/components/trail/trail-contribution-bar", () => "TrailContributionBar");
jest.mock("@/components/trail/trail-info", () => "TrailInfo");
jest.mock("@/components/trail/trail-description", () => "TrailDescription");
jest.mock("@/components/trail/trail-misc-section/trail-misc-accordion", () => "TrailMiscInfo");
jest.mock("@/components/trail/user-action-bar/user-bar", () => "UserBar");

jest.mock("@/components/trail/trail-map", () => {
  const { Pressable, Text } = jest.requireActual("react-native");
  const ReactActual = jest.requireActual("react");
  return {
    __esModule: true,
    default: ({ onPress }: { onPress: () => void }) =>
      ReactActual.createElement(Pressable, { onPress }, ReactActual.createElement(Text, null, "trail-map")),
  };
});

jest.mock("@/components/review/trail-reviews-container", () => {
  const { Pressable, Text } = jest.requireActual("react-native");
  const ReactActual = jest.requireActual("react");
  function TrailReviewsContainer(props: {
    onReviewsLoaded: (reviews: unknown[], total: number) => void;
    surfaceToScrollToRef: { current: unknown };
  }) {
    // keep-comment: where the reviews sit on the screen, which Jest has no layout to tell
    ReactActual.useImperativeHandle(props.surfaceToScrollToRef, () => ({
      measureInWindow: (callback: (x: number, y: number) => void) => callback(0, 500),
    }));
    return ReactActual.createElement(
      Pressable,
      { onPress: () => props.onReviewsLoaded([{ identifier: "r1", rating: 4 }], 3) },
      ReactActual.createElement(Text, null, "reviews-loaded"),
    );
  }
  return { __esModule: true, default: TrailReviewsContainer };
});

function trail(overrides: Partial<Trail> = {}): Trail {
  return {
    identifier: "trail-1",
    name: "Kvarnstigen",
    trailLength: 4.2,
    city: "Borås",
    classification: 2,
    description: "En stig längs ån.",
    trailImagesResponse: [],
    ...overrides,
  } as Trail;
}

const COORDINATES = JSON.stringify([
  { latitude: 57.72, longitude: 12.94 },
  { latitude: 57.73, longitude: 12.95 },
]);

async function show() {
  const rendered = await renderWithProviders(
    <TrailDetailsScreen followRoute="/(tabs)/(map)/follow/[identifier]" guideRoute="/(tabs)/(map)/guide" />,
  );
  await flushUntil(() => screen.queryByText("Kvarnstigen"));
  return rendered;
}

// keep-comment: guardedNavigate keeps the last navigation in module state, so the clock must keep rising across tests
let clock = 6_000_000;

beforeEach(() => {
  jest.clearAllMocks();
  mockGetTrail.mockResolvedValue(trail());
  mockGetObstacles.mockResolvedValue([]);
  mockGetCoordinates.mockResolvedValue({ coordinates: COORDINATES });
  jest.spyOn(Date, "now").mockImplementation(() => (clock += 1000));
});

afterEach(() => {
  jest.restoreAllMocks();
});

it("waits for the trail before drawing anything else", async () => {
  mockGetTrail.mockReturnValue(new Promise(() => {}));
  await renderWithProviders(
    <TrailDetailsScreen followRoute="/(tabs)/(map)/follow/[identifier]" guideRoute="/(tabs)/(map)/guide" />,
  );

  expect(screen.queryByText("Kvarnstigen")).toBeNull();
  expect(screen.queryByTestId("back-to-top")).toBeNull();
});

it("offers a way back and a retry when the trail cannot be fetched", async () => {
  mockGetTrail.mockRejectedValue(new Error("500"));
  await renderWithProviders(
    <TrailDetailsScreen followRoute="/(tabs)/(map)/follow/[identifier]" guideRoute="/(tabs)/(map)/guide" />,
  );
  await flushUntil(() => screen.queryByText("Försök igen"));

  expect(screen.queryByText("Kvarnstigen")).toBeNull();
  const retry = screen.getByText("Försök igen");
  expect(retry).toBeTruthy();
  expect(screen.getByTestId("back-button")).toBeTruthy();

  mockGetTrail.mockResolvedValue(trail());
  await fireEvent.press(retry);
  await flushUntil(() => screen.queryByText("Kvarnstigen"));
  expect(screen.getByText("Kvarnstigen")).toBeTruthy();
});

it("uses the shared header, with the trail as title and its city below", async () => {
  await show();

  expect(screen.getByTestId("trail-details-header")).toHaveStyle({ paddingHorizontal: SCREEN_PADDING });
  expect(within(screen.getByTestId("trail-details-header-bar")).getByTestId("back-button")).toBeTruthy();
  expect(screen.getByRole("header", { name: "Kvarnstigen" })).toBeTruthy();
  expect(within(screen.getByTestId("trail-details-header-subtitle")).getByText("Borås")).toBeTruthy();
});

it.each(["", "   "])("leaves the city line out when the trail has no city (%j)", async (city) => {
  mockGetTrail.mockResolvedValue(trail({ city }));
  await show();

  expect(screen.queryByTestId("trail-details-header-subtitle")).toBeNull();
});

it("shows the trail once it arrives", async () => {
  await show();

  expect(screen.getByText("Kvarnstigen")).toBeTruthy();
});

it("jumps to the reviews from the link under the images", async () => {
  const nativeScrollTo = jest.spyOn(ScrollView.prototype, "scrollTo").mockImplementation(() => {});
  const measured = await stubMeasureInWindow({ x: 0, y: 150, width: 390, height: 650 });
  await show();
  await fireEvent.press(screen.getByText("reviews-loaded"));
  await scrollTo("trail-details-scroll", 40);

  await fireEvent.press(screen.getByText("Läs recensioner"));
  measured.restore();

  expect(nativeScrollTo).toHaveBeenCalledWith({ y: 390, animated: true });
});

it("puts who shared a walk from a user below the images and above the trail info", async () => {
  mockGetTrail.mockResolvedValue(
    trail({ contribution: { submitterNickName: "Vandrarvennen", publishedAt: "2026-09-02T10:00:00Z", likeCount: 2 } }),
  );
  await show();

  const order = screen.container
    .queryAll((node) => ["ImageGallery", "TrailContributionBar", "TrailInfo"].includes(node.type))
    .map((node) => node.type);
  expect(order).toEqual(["ImageGallery", "TrailContributionBar", "TrailInfo"]);
});

it("leaves the byline out for a curated trail", async () => {
  await show();

  expect(screen.container.queryAll((node) => node.type === "TrailContributionBar")).toHaveLength(0);
});

// The map waits for the geometry and the end of the screen transition; a MapView built during
// the push animation stutters it.
it("holds a skeleton where the map goes until the route is in", async () => {
  mockGetCoordinates.mockResolvedValue({ coordinates: "[]" });
  await show();
  await settle();

  expect(screen.getByText("Laddar karta...")).toBeTruthy();
  expect(screen.queryByText("trail-map")).toBeNull();
});

it("draws the map once the route is in, and opens the follow view in this stack", async () => {
  await show();
  await flushUntil(() => screen.queryByText("trail-map"));

  await fireEvent.press(screen.getByText("trail-map"));

  expect(mockNavigate).toHaveBeenCalledWith({
    pathname: "/(tabs)/(map)/follow/[identifier]",
    params: { identifier: "trail-1" },
  });
});

it("opens the nature guide in this stack", async () => {
  await show();

  const [misc] = screen.container.queryAll((node) => node.type === "TrailMiscInfo");
  defined(misc, "TrailMiscInfo").props.onOpenGuide();

  expect(mockNavigate).toHaveBeenCalledWith("/(tabs)/(map)/guide");
});

// The warning is the only sign a trail is blocked, and it stays away when nothing is reported.
it("warns about obstacles only when there are some, and opens them", async () => {
  const { unmount } = await show();
  expect(screen.queryByText(/hinder/i)).toBeNull();
  await unmount();

  mockGetObstacles.mockResolvedValue([{ identifier: "o1", issueType: "FallenTree", description: "Träd över stigen" }]);
  await show();
  await flushUntil(() => screen.queryByText(/hinder/i));

  expect(screen.getByText(/hinder/i)).toBeTruthy();
});

it("explains the solved count once, above the obstacle list, not on every obstacle", async () => {
  mockGetObstacles.mockResolvedValue([
    { identifier: "o1", issueType: "Mud", description: "Lerigt vid bron", createdAt: "2026-11-14T10:00:00Z" },
  ]);
  await show();
  await flushUntil(() => screen.queryByText("Hinder rapporterade längs promenaden!"));

  await fireEvent.press(screen.getByText("Hinder rapporterade längs promenaden!"));

  expect(screen.getByText(/3 bekräftelser eller 30 dagar/)).toBeTruthy();
  expect(screen.getByText("Inte kvar?")).toBeTruthy();
  expect(screen.queryByLabelText("Är hindret inte kvar?")).toBeNull();
});

// keep-comment: deleting the last obstacle, or its third solved vote, refetches an empty list under the open modal
it("closes the obstacle list once its last obstacle is gone, and keeps it closed when another is reported", async () => {
  const banner = "Hinder rapporterade längs promenaden!";
  const obstacle = (identifier: string) => ({
    identifier,
    issueType: "Mud",
    description: "Lerigt vid bron",
    createdAt: "2026-11-14T10:00:00Z",
  });
  mockGetObstacles.mockResolvedValue([obstacle("o1")]);
  const { queryClient } = await show();
  const refetchObstacles = async (obstacles: unknown[]) => {
    mockGetObstacles.mockResolvedValue(obstacles);
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: ["obstacles"] });
    });
  };
  await flushUntil(() => screen.queryByText(banner));
  await fireEvent.press(screen.getByText(banner));
  expect(screen.getByText("Rapporterade hinder")).toBeTruthy();

  await refetchObstacles([]);
  await flushUntilGone(() => screen.queryByText("Rapporterade hinder"));
  expect(screen.queryByText(banner)).toBeNull();

  await refetchObstacles([obstacle("o2")]);
  await flushUntil(() => screen.queryByText(banner));
  expect(screen.queryByText("Rapporterade hinder")).toBeNull();
});

// The rating row follows what the reviews container reports, so it waits for something to count.
it("shows the rating row only once reviews have been counted", async () => {
  await show();
  expect(screen.queryByText("Läs recensioner")).toBeNull();

  await fireEvent.press(screen.getByText("reviews-loaded"));

  expect(screen.getByText("Läs recensioner")).toBeTruthy();
  // The count is a sibling string inside the same Text as the label.
  expect(screen.getByText(/(3)/)).toBeTruthy();
});

it("keeps the trail on screen when a later refetch fails", async () => {
  const { queryClient } = await show();
  mockGetTrail.mockRejectedValue(new TypeError("Network request failed"));
  await act(async () => {
    await queryClient.refetchQueries();
  });
  // Gives an error screen every tick it would need to replace the content. keep-comment: react-query notifies on a timer
  await flushUntil(() => screen.queryByText("Försök igen") ?? screen.queryByText("Något gick fel"));

  expect(screen.getByText("Kvarnstigen")).toBeTruthy();
  expect(screen.queryByText("Försök igen")).toBeNull();
});
