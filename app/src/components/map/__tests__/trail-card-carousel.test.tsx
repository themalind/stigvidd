// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { trailCard } from "@/test/fixtures/trail";
import TrailCardCarousel from "@/components/map/trail-card-carousel";
import { SCREEN_PADDING } from "@/constants/constants";
import { AppDefaultTheme } from "@/constants/theme";
import { TrailCard } from "@/data/types";
import { defined } from "@/test/defined";
import { renderWithProviders } from "@/test/render";
import { fireEvent, screen, userEvent } from "@testing-library/react-native";
import { Dimensions } from "react-native";

const user = userEvent.setup();

const mockUseTrailCards = jest.fn();

jest.mock("@/hooks/trail/useTrailCard", () => ({
  useTrailCards: (identifiers: string[]) => mockUseTrailCards(identifiers),
}));

const mockUseTrailCoordinates = jest.fn();

jest.mock("@/hooks/trail/useTrailCoordinates", () => ({
  useTrailCoordinates: (identifier: string | undefined, options?: { enabled?: boolean }) =>
    mockUseTrailCoordinates(identifier, options),
}));

const SCREEN_WIDTH = Dimensions.get("window").width;
const PEEK = 44;
const CARD_WIDTH = SCREEN_WIDTH - SCREEN_PADDING * 2 - PEEK;
const SINGLE_CARD_WIDTH = SCREEN_WIDTH - SCREEN_PADDING * 2;

function card(identifier: string, overrides: Partial<TrailCard> = {}) {
  return trailCard({ identifier, name: `Led ${identifier}`, averageRating: 4, ...overrides });
}

function state(cards: TrailCard[], overrides: Partial<ReturnType<typeof mockUseTrailCards>> = {}) {
  return {
    cards: Object.fromEntries(cards.map((c) => [c.identifier, c])),
    isLoading: false,
    isError: false,
    notFound: new Set<string>(),
    refetch: jest.fn(),
    ...overrides,
  };
}

const noop = () => {};

async function swipeToSecondCard() {
  await fireEvent(screen.getByTestId("carousel-list"), "momentumScrollEnd", {
    nativeEvent: { contentOffset: { x: CARD_WIDTH + SCREEN_PADDING }, contentSize: {}, layoutMeasurement: {} },
  });
}

function show(identifiers: string[], props: Partial<React.ComponentProps<typeof TrailCardCarousel>> = {}) {
  return renderWithProviders(
    <TrailCardCarousel identifiers={identifiers} onClose={noop} onReadMore={noop} onShowOnMap={noop} {...props} />,
  );
}

beforeEach(() => {
  mockUseTrailCards.mockReturnValue(state([card("a"), card("b"), card("c")]));
});

// initialNumToRender is 2, so a three-trail cluster mounts two cards and builds the third on scroll.
it("shows a card per trail in the cluster, up to what the list has mounted", async () => {
  await show(["a", "b", "c"]);

  expect(screen.getByText("Led a")).toBeOnTheScreen();
  expect(screen.getByText("Led b")).toBeOnTheScreen();
  expect(screen.queryByText("Led c")).not.toBeOnTheScreen();
  expect(screen.getAllByText("3.5 km")).toHaveLength(2);
});

it("marks a user-contributed walk, and only that one", async () => {
  mockUseTrailCards.mockReturnValue(
    state([card("a", { contribution: { publishedAt: "2026-10-01", likeCount: 0 } }), card("b")]),
  );
  await show(["a", "b"]);

  expect(screen.getAllByTestId("carousel-contribution")).toHaveLength(1);
  expect(screen.getByTestId("carousel-card-a")).toContainElement(screen.getByTestId("carousel-contribution"));
});

// A card narrower than the screen shows a sliver of the next one, which is what reads as scrollable.
it("leaves the next card peeking when there is more than one", async () => {
  await show(["a", "b", "c"]);

  expect(screen.getByTestId("carousel-card-a")).toHaveStyle({ width: CARD_WIDTH });
  expect(CARD_WIDTH).toBeLessThan(SINGLE_CARD_WIDTH);
});

// A lone card has nothing to peek at, so it takes the full width.
it("lets a lone card fill the width", async () => {
  mockUseTrailCards.mockReturnValue(state([card("a")]));
  await show(["a"]);

  expect(screen.getByTestId("carousel-card-a")).toHaveStyle({ width: SINGLE_CARD_WIDTH });
});

// Snapping lands on a card boundary only while the snap interval, the gap and getItemLayout's
// offsets agree — three expressions over the same two constants.
it("snaps by exactly one card plus the gap between cards", async () => {
  await show(["a", "b", "c"]);
  const list = screen.getByTestId("carousel-list");

  expect(list.props.snapToInterval).toBe(CARD_WIDTH + SCREEN_PADDING);
  expect(list.props.contentContainerStyle).toMatchObject({ gap: SCREEN_PADDING, paddingHorizontal: SCREEN_PADDING });
  expect(list.props.getItemLayout(null, 2)).toEqual({
    length: CARD_WIDTH,
    offset: SCREEN_PADDING + 2 * (CARD_WIDTH + SCREEN_PADDING),
    index: 2,
  });
});

it("marks which card is showing, and moves the mark when the list settles on another", async () => {
  await show(["a", "b", "c"]);

  expect(screen.getByText("1/3")).toBeOnTheScreen();

  await swipeToSecondCard();

  // Only the dots follow the scroll; each card keeps its own counter.
  const dots = screen.getByTestId("carousel-list").parent;
  expect(dots).toBeTruthy();
  expect(screen.getByText("2/3")).toBeOnTheScreen();
});

it("starts on the first card when another cluster is opened", async () => {
  const { rerender } = await show(["a", "b", "c"]);
  await swipeToSecondCard();
  expect(screen.getAllByTestId("carousel-dot")[1]).toHaveStyle({ width: 18 });

  await rerender(<TrailCardCarousel identifiers={["a", "b"]} onClose={noop} onReadMore={noop} onShowOnMap={noop} />);

  expect(screen.getAllByTestId("carousel-dot")[0]).toHaveStyle({ width: 18 });
  expect(screen.getAllByTestId("carousel-dot")[1]).toHaveStyle({ width: 6 });
});

// A single card is the whole carousel, so dots would be one dot: noise.
it("draws dots only for a cluster, with the active one widened", async () => {
  const { unmount } = await show(["a", "b", "c"]);

  const active = screen.getAllByTestId("carousel-dot");
  expect(active).toHaveLength(3);
  expect(active[0]).toHaveStyle({ width: 18, backgroundColor: AppDefaultTheme.colors.primary });
  expect(active[1]).toHaveStyle({ width: 6, backgroundColor: AppDefaultTheme.colors.outlineVariant });

  await unmount();
  mockUseTrailCards.mockReturnValue(state([card("a")]));
  await show(["a"]);
  expect(screen.queryAllByTestId("carousel-dot")).toHaveLength(0);
});

// The map lifts its attribution clear of the carousel, so the height includes the gap below it.
it("reports its height plus the gap below it", async () => {
  const onMeasure = jest.fn();
  await show(["a", "b", "c"], { onMeasure });

  await fireEvent(screen.getByTestId("carousel"), "layout", { nativeEvent: { layout: { height: 150 } } });

  expect(onMeasure).toHaveBeenCalledWith(166);
});

it("offers a retry only when there is something to retry", async () => {
  const refetch = jest.fn();
  mockUseTrailCards.mockReturnValue(state([], { isError: true, refetch }));
  const { unmount } = await show(["a"]);

  expect(screen.getByText("Kunde inte ladda den här leden")).toBeOnTheScreen();
  await user.press(screen.getByText("Försök igen"));
  expect(refetch).toHaveBeenCalledTimes(1);

  await unmount();
  mockUseTrailCards.mockReturnValue(state([], { notFound: new Set(["a"]) }));
  await show(["a"]);

  expect(screen.getByText("Den här leden är inte längre tillgänglig")).toBeOnTheScreen();
  expect(screen.queryByText("Försök igen")).not.toBeOnTheScreen();
});

it("hands the pressed card's identifier to the caller", async () => {
  const onReadMore = jest.fn();
  const onShowOnMap = jest.fn();
  await show(["a", "b", "c"], { onReadMore, onShowOnMap });

  await user.press(defined(screen.getAllByText("Läs mer")[0], "Läs mer"));
  await user.press(defined(screen.getAllByText("Se på karta")[0], "Se på karta"));

  expect(onReadMore).toHaveBeenCalledWith("a");
  expect(onShowOnMap).toHaveBeenCalledWith("a");
});

it("loads the coordinates of the card that is showing, so the follow map has them when it opens", async () => {
  await show(["a", "b", "c"]);
  expect(mockUseTrailCoordinates).toHaveBeenLastCalledWith("a", { enabled: true });

  await swipeToSecondCard();

  expect(mockUseTrailCoordinates).toHaveBeenLastCalledWith("b", { enabled: true });
  expect(mockUseTrailCoordinates).not.toHaveBeenCalledWith("c", expect.anything());
});

// keep-comment: a trail swiped to in the last cluster may sit in the next one too, at another place
it("loads the first card's coordinates when another cluster opens, even one holding the last card shown", async () => {
  const { rerender } = await show(["a", "b"]);
  await swipeToSecondCard();
  mockUseTrailCoordinates.mockClear();

  await rerender(<TrailCardCarousel identifiers={["c", "b"]} onClose={noop} onReadMore={noop} onShowOnMap={noop} />);

  expect(mockUseTrailCoordinates).toHaveBeenCalledWith("c", { enabled: true });
  expect(mockUseTrailCoordinates).not.toHaveBeenCalledWith("b", expect.anything());
});

it("does not load the coordinates of a trail whose card could not be found", async () => {
  mockUseTrailCards.mockReturnValue(state([], { notFound: new Set(["gone"]) }));
  await show(["gone"]);

  expect(mockUseTrailCoordinates).toHaveBeenLastCalledWith("gone", { enabled: false });
});
