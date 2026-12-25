// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { deferred } from "@/test/deferred";
import { review as baseReview } from "@/test/fixtures/review";
import { trail as baseTrail } from "@/test/fixtures/trail";
import { getOwnReview, getReviewsByTrailIdentifier } from "@/api/reviews";
import TrailReviewsContainer from "@/components/review/trail-reviews-container";
import { AppDarkTheme, AppDefaultTheme } from "@/constants/theme";
import { PagedReviewResponse, Review } from "@/data/types";
import { queryByType } from "@/test/composites";
import { drainTimers, pressWhileHeld, settle } from "@/test/flush";
import { renderWithProviders } from "@/test/render";
import { act, screen, userEvent, waitFor } from "@testing-library/react-native";
import { ComponentRef, createRef } from "react";
import { ActivityIndicator, View } from "react-native";

const user = userEvent.setup();

const mockGetReviews = jest.mocked(getReviewsByTrailIdentifier);
const mockNavigate = jest.fn();

const mockGetOwnReview = jest.mocked(getOwnReview);
const mockModalProps = jest.fn();

jest.mock("@/api/reviews");

let mockCanWrite = true;
jest.mock("@/hooks/auth/useCanWrite", () => ({
  useCanWrite: () =>
    mockIsAuthenticated
      ? { canWrite: mockCanWrite, reason: mockCanWrite ? null : "banned" }
      : { canWrite: false, reason: "unauthenticated" },
}));

let mockHasReviewed: boolean | undefined = false;
jest.mock("@/hooks/review/useHasReviewedTrail", () => ({
  useHasReviewedTrail: () => ({ data: mockHasReviewed }),
}));

let mockIsAuthenticated = true;
jest.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ isAuthenticated: mockIsAuthenticated }),
}));

jest.mock("@/hooks/useOpenTabStart", () => ({ useOpenTabStart: () => jest.fn() }));

jest.mock("expo-router", () => ({
  router: { navigate: (...args: unknown[]) => mockNavigate(...args) },
}));

// The list has its own suite; this container decides which reviews reach it and whether they can be edited. keep-comment: why the list is mocked
jest.mock("@/components/review/review-section", () => {
  const { Pressable, Text, View } = jest.requireActual("react-native");
  const ReactActual = jest.requireActual("react");
  return {
    __esModule: true,
    default: ({ reviews, onEditOwn }: { reviews: { identifier: string }[]; onEditOwn?: () => void }) =>
      ReactActual.createElement(
        View,
        null,
        ReactActual.createElement(Text, { testID: "review-section" }, reviews.map((r) => r.identifier).join(",")),
        onEditOwn &&
          ReactActual.createElement(
            Pressable,
            { testID: "edit-first-review", onPress: onEditOwn },
            ReactActual.createElement(Text, null, "edit"),
          ),
      ),
  };
});

// The modal is a Portal over a form with its own suite; only the props it opens with matter. keep-comment: why the modal is mocked
jest.mock("@/components/review/add/add-review-modal", () => {
  const { Text } = jest.requireActual("react-native");
  const ReactActual = jest.requireActual("react");
  return {
    __esModule: true,
    default: ({
      visible,
      trailIdentifier,
      trailName,
      trailLength,
      review,
      onDismiss,
    }: {
      visible: boolean;
      trailIdentifier: string;
      trailName: string;
      trailLength: number;
      review?: { identifier: string };
      onDismiss: () => void;
    }) =>
      (mockModalProps({ visible, review }) ?? visible)
        ? ReactActual.createElement(
            Text,
            { testID: review ? "edit-review-modal" : "add-review-modal", onPress: onDismiss },
            `${trailIdentifier}|${trailName}|${trailLength}${review ? `|${review.identifier}` : ""}`,
          )
        : null,
  };
});

const TRAIL_ID = "8d2b0f4c-2a11-4a0e-9e6f-7c3b5d1a2f90";

function trail() {
  return baseTrail({ identifier: TRAIL_ID, name: "Kvarnstigen", trailLength: 4.2 });
}

function review(identifier: string) {
  return baseReview({
    identifier,
    rating: 4,
    userName: "Alva",
    createdAt: "2026-05-01T10:00:00Z",
    userIdentifier: "u1",
    trailIdentifier: TRAIL_ID,
  });
}

function page(overrides: Partial<PagedReviewResponse> = {}): PagedReviewResponse {
  return { reviews: [review("r1")], hasMore: false, page: 0, total: 1, ...overrides };
}

const onReviewsLoaded = jest.fn();

async function show(theme: typeof AppDefaultTheme | typeof AppDarkTheme = AppDefaultTheme) {
  const rendered = await renderWithProviders(
    <TrailReviewsContainer
      trail={trail()}
      surfaceToScrollToRef={createRef<ComponentRef<typeof View>>()}
      onReviewsLoaded={onReviewsLoaded}
    />,
    { theme },
  );
  await screen.findByText(/^(Recensioner|Något gick fel)$/);
  return rendered;
}

beforeEach(() => {
  mockHasReviewed = false;
  mockIsAuthenticated = true;
  mockCanWrite = true;
  mockGetReviews.mockResolvedValue(page());
});

it("asks for the first five reviews of this trail", async () => {
  await show();

  expect(mockGetReviews).toHaveBeenCalledWith(TRAIL_ID, 0, 5);
});

it("shows a spinner rather than an empty review list while the first page is in flight", async () => {
  const response = deferred<PagedReviewResponse>();
  mockGetReviews.mockReturnValue(response.promise);

  await renderWithProviders(
    <TrailReviewsContainer trail={trail()} surfaceToScrollToRef={createRef<ComponentRef<typeof View>>()} />,
  );
  await settle();

  expect(queryByType(ActivityIndicator)).not.toBeNull();
  expect(screen.queryByTestId("empty-state-hint")).not.toBeOnTheScreen();

  response.resolve(page());
  await screen.findByText("Recensioner");
  expect(queryByType(ActivityIndicator)).toBeNull();
});

it("counts every review on the trail, not the ones loaded", async () => {
  mockGetReviews.mockResolvedValue(page({ reviews: [review("r1"), review("r2")], hasMore: true, total: 17 }));

  await show();

  expect(screen.getByText("(17)")).toBeOnTheScreen();
});

it("invites to the first review, from one button only", async () => {
  mockGetReviews.mockResolvedValue(page({ reviews: [], hasMore: false, total: 0 }));

  await show();

  expect(screen.getByText("Bli först med att recensera")).toBeOnTheScreen();
  expect(screen.getByText("(0)")).toBeOnTheScreen();
  expect(screen.queryByTestId("review-section")).not.toBeOnTheScreen();
  expect(screen.queryByTestId("add-review-button")).not.toBeOnTheScreen();

  await user.press(screen.getByRole("button", { name: "Skriv en recension" }));
  expect(screen.getByTestId("add-review-modal")).toBeOnTheScreen();
});

it("does not invite someone who has reviewed the trail, though the list is empty", async () => {
  mockHasReviewed = true;
  mockGetReviews.mockResolvedValue(page({ reviews: [], hasMore: false, total: 0 }));

  await show();

  expect(screen.getByText("Det finns inga recensioner här ännu.")).toBeOnTheScreen();
  expect(screen.queryByTestId("empty-state-hint")).not.toBeOnTheScreen();
});

it("hands the loaded reviews and the total up to the screen", async () => {
  mockGetReviews.mockResolvedValue(page({ reviews: [review("r1"), review("r2")], total: 9 }));

  await show();

  expect(onReviewsLoaded).toHaveBeenLastCalledWith(
    [expect.objectContaining({ identifier: "r1" }), expect.objectContaining({ identifier: "r2" })],
    9,
  );
});

it("offers no load-more button when the first page is the whole list", async () => {
  await show();

  expect(screen.getByTestId("review-section")).toHaveTextContent("r1");
  expect(screen.queryByText("Ladda fler")).not.toBeOnTheScreen();
});

it("appends the next page below the ones already shown", async () => {
  mockGetReviews.mockResolvedValueOnce(page({ reviews: [review("r1")], hasMore: true, total: 2 }));
  mockGetReviews.mockResolvedValueOnce(page({ reviews: [review("r2")], hasMore: false, page: 1, total: 2 }));

  await show();
  await user.press(screen.getByText("Ladda fler"));
  await waitFor(() => expect(screen.getByTestId("review-section").props.children).toBe("r1,r2"));

  expect(mockGetReviews).toHaveBeenLastCalledWith(TRAIL_ID, 1, 5);
  expect(screen.getByTestId("review-section")).toHaveTextContent("r1,r2");
  expect(screen.queryByText("Ladda fler")).not.toBeOnTheScreen();
});

// Without the disable, a second press starts the same page over again. keep-comment: what the guarded bug looks like
it("disables the load-more button while the next page is loading", async () => {
  mockGetReviews.mockResolvedValueOnce(page({ reviews: [review("r1")], hasMore: true, total: 2 }));
  const response = deferred<PagedReviewResponse>();
  mockGetReviews.mockReturnValueOnce(response.promise);

  await show();
  await pressWhileHeld(screen.getByText("Ladda fler"));
  expect(await screen.findByText("Laddar fler...")).toBeOnTheScreen();
  await user.press(screen.getByText("Laddar fler..."));
  expect(mockGetReviews).toHaveBeenCalledTimes(2);

  response.resolve(page({ reviews: [review("r2")], hasMore: false, page: 1, total: 2 }));
  await waitFor(() => expect(screen.queryByText("Laddar fler...")).not.toBeOnTheScreen());
});

it("shows the error view rather than an empty section when the reviews fail to load", async () => {
  mockGetReviews.mockRejectedValue(new Error("nätverket"));

  await show();

  expect(screen.getByText("Något gick fel")).toBeOnTheScreen();
  expect(screen.queryByText("Recensioner")).not.toBeOnTheScreen();
});

it("loads the reviews again when the user retries after a failure", async () => {
  mockGetReviews.mockRejectedValueOnce(new Error("nätverket"));

  await show();
  await user.press(screen.getByText("Försök igen"));
  await screen.findByText("Recensioner");

  expect(screen.getByTestId("review-section").props.children).toBe("r1");
});

it("hides the write-review icon once the user has reviewed this trail", async () => {
  mockHasReviewed = true;

  await show();

  expect(screen.queryByTestId("icon-create-outline")).not.toBeOnTheScreen();
});

it("asks an anonymous visitor to log in instead of opening the form", async () => {
  mockIsAuthenticated = false;

  await show();
  await user.press(screen.getByRole("button", { name: "Skapa en recension" }));

  expect(screen.getByText("Du behöver vara inloggad för att skriva en recension.")).toBeOnTheScreen();
  expect(screen.queryByTestId("add-review-modal")).not.toBeOnTheScreen();
});

it("opens the form on the review as the server has it now, not as the list cached it", async () => {
  mockGetOwnReview.mockResolvedValue(review("r1-fresh"));
  await show();
  expect(screen.queryByTestId("edit-review-modal")).not.toBeOnTheScreen();

  await user.press(screen.getByTestId("edit-first-review"));

  expect(mockGetOwnReview).toHaveBeenCalledWith(TRAIL_ID);
  expect(screen.getByTestId("edit-review-modal")).toHaveTextContent(`${TRAIL_ID}|Kvarnstigen|4.2|r1-fresh`);
});

it("fetches the review once when the pencil is pressed again while it loads", async () => {
  const response = deferred<Review>();
  mockGetOwnReview.mockReturnValue(response.promise);
  await show();

  await user.press(screen.getByTestId("edit-first-review"));
  await user.press(screen.getByTestId("edit-first-review"));

  expect(mockGetOwnReview).toHaveBeenCalledTimes(1);

  await act(async () => response.resolve(review("r1")));
  expect(await screen.findByTestId("edit-review-modal")).toHaveTextContent(`${TRAIL_ID}|Kvarnstigen|4.2|r1`);
});

it("opens no form when the review cannot be fetched", async () => {
  mockGetOwnReview.mockRejectedValue(new Error("offline"));
  await show();

  await user.press(screen.getByTestId("edit-first-review"));

  expect(screen.queryByTestId("edit-review-modal")).not.toBeOnTheScreen();
});

it("tells a banned user so instead of opening their review", async () => {
  mockCanWrite = false;
  await show();

  await user.press(screen.getByTestId("edit-first-review"));

  expect(screen.getByText("Du har blivit avstängd")).toBeOnTheScreen();
  expect(mockGetOwnReview).not.toHaveBeenCalled();
  expect(screen.queryByTestId("edit-review-modal")).not.toBeOnTheScreen();
});

it("tells a banned user so instead of opening an empty review form", async () => {
  mockCanWrite = false;
  await show();

  await user.press(screen.getByRole("button", { name: "Skapa en recension" }));

  expect(screen.getByText("Du har blivit avstängd")).toBeOnTheScreen();
  expect(screen.queryByTestId("add-review-modal")).not.toBeOnTheScreen();
});

it("closes the edit form when it is dismissed", async () => {
  mockGetOwnReview.mockResolvedValue(review("r1"));
  await show();
  await user.press(screen.getByTestId("edit-first-review"));

  await user.press(screen.getByTestId("edit-review-modal"));

  expect(screen.queryByTestId("edit-review-modal")).not.toBeOnTheScreen();
});

// Unmounting on close drops the modal's closing animation. keep-comment: what the guarded bug looks like
it("keeps the edit form mounted with its review while it closes", async () => {
  mockGetOwnReview.mockResolvedValue(review("r1"));
  await show();
  await user.press(screen.getByTestId("edit-first-review"));

  mockModalProps.mockClear();
  await user.press(screen.getByTestId("edit-review-modal"));

  expect(mockModalProps).toHaveBeenLastCalledWith(
    expect.objectContaining({ visible: false, review: expect.objectContaining({ identifier: "r1" }) }),
  );
});

it("opens the form on the trail being viewed", async () => {
  await show();
  await user.press(screen.getByRole("button", { name: "Skapa en recension" }));

  expect(screen.getByTestId("add-review-modal")).toHaveTextContent(`${TRAIL_ID}|Kvarnstigen|4.2`);
  expect(screen.queryByText("Du behöver vara inloggad för att skriva en recension.")).not.toBeOnTheScreen();
});

it("keeps the reviews on a rounded, padded surface in the theme's surface colour", async () => {
  await show();

  expect(screen.getByTestId("reviews-surface")).toHaveStyle({
    borderRadius: 5,
    padding: 25,
    gap: 10,
    backgroundColor: AppDefaultTheme.colors.surface,
  });
});

it("draws the surface in the dark theme's colour too", async () => {
  await show(AppDarkTheme);

  expect(screen.getByTestId("reviews-surface")).toHaveStyle({ backgroundColor: AppDarkTheme.colors.surface });
});

it("keeps the reviews on screen when a later refetch fails", async () => {
  const { queryClient } = await show();
  await screen.findByText("Recensioner");
  mockGetReviews.mockRejectedValue(new TypeError("Network request failed"));
  await act(async () => {
    await queryClient.refetchQueries();
  });
  // Gives an error screen every tick it would need to replace the content. keep-comment: react-query notifies on a timer
  await drainTimers();

  expect(screen.getByText("Recensioner")).toBeOnTheScreen();
  expect(screen.queryByText("Något gick fel")).not.toBeOnTheScreen();
});
