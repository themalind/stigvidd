// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { review } from "@/test/fixtures/review";
import { trail as baseTrail } from "@/test/fixtures/trail";
import { getOwnReview, hasReviewedTrail } from "@/api/reviews";
import { ApiError } from "@/api/core/api-error";
import UserRating from "@/components/trail/user-action-bar/user-rating";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent } from "@testing-library/react-native";

const user = userEvent.setup();

const TRAIL_ID = "0a5f0f5e-1f65-4a52-9a2e-1e35a1c9c7b1";

let mockIsAuthenticated = true;
jest.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ isAuthenticated: mockIsAuthenticated }),
}));

let mockHasReviewed: boolean | undefined = false;
jest.mock("@/hooks/review/useHasReviewedTrail", () => ({
  useHasReviewedTrail: (...args: unknown[]) => {
    mockUseHasReviewedTrail(...args);
    return { data: mockHasReviewed };
  },
}));
const mockUseHasReviewedTrail = jest.fn();

// The review modal has its own suite; what this button decides is whether to open it and with what.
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
            { testID: "add-review", onPress: onDismiss },
            `${trailIdentifier}|${trailName}|${trailLength}${review ? `|${review.identifier}` : ""}`,
          )
        : null,
  };
});

const mockGetOwnReview = jest.mocked(getOwnReview);
const mockHasReviewedTrailApi = jest.mocked(hasReviewedTrail);
const mockModalProps = jest.fn();
jest.mock("@/api/reviews");

function trail() {
  return baseTrail({ identifier: TRAIL_ID, name: "Kronängsleden", trailLength: 4.2 });
}

beforeEach(() => {
  mockIsAuthenticated = true;
  mockHasReviewed = false;
});

describe("UserRating", () => {
  it("invites a rating when the trail has none from this user", async () => {
    await renderWithProviders(<UserRating trail={trail()} />);

    expect(screen.getByText("Betygsätt")).toBeOnTheScreen();
    expect(screen.getByTestId("icon-thumb-up-off-alt")).toBeOnTheScreen();
  });

  it("shows the trail as rated once the user has reviewed it", async () => {
    mockHasReviewed = true;
    await renderWithProviders(<UserRating trail={trail()} />);

    expect(screen.getByText("Betygsatt")).toBeOnTheScreen();
    expect(screen.getByTestId("icon-thumb-up-alt")).toBeOnTheScreen();
  });

  it("asks about this trail", async () => {
    await renderWithProviders(<UserRating trail={trail()} />);
    expect(mockUseHasReviewedTrail).toHaveBeenCalledWith(TRAIL_ID);
  });

  it("opens the review form with the trail it belongs to", async () => {
    await renderWithProviders(<UserRating trail={trail()} />);
    await user.press(screen.getByText("Betygsätt"));

    expect(screen.getByTestId("add-review")).toHaveTextContent(`${TRAIL_ID}|Kronängsleden|4.2`);
  });

  it("keeps the form closed until pressed", async () => {
    await renderWithProviders(<UserRating trail={trail()} />);
    expect(screen.queryByTestId("add-review")).not.toBeOnTheScreen();
  });

  it("asks a signed-out user to sign in instead of opening the form", async () => {
    mockIsAuthenticated = false;
    await renderWithProviders(<UserRating trail={trail()} />);
    await user.press(screen.getByText("Betygsätt"));

    expect(screen.getByText("Du behöver vara inloggad för att lägga till en recension.")).toBeOnTheScreen();
    expect(screen.queryByTestId("add-review")).not.toBeOnTheScreen();
  });

  it("opens the user's own review for editing when the trail is already rated", async () => {
    mockHasReviewed = true;
    mockGetOwnReview.mockResolvedValue(review());
    await renderWithProviders(<UserRating trail={trail()} />);
    await user.press(screen.getByText("Betygsatt"));

    expect(mockGetOwnReview).toHaveBeenCalledWith(TRAIL_ID);
    expect(screen.getByTestId("add-review")).toHaveTextContent(`${TRAIL_ID}|Kronängsleden|4.2|r1`);
  });

  it("opens no form when the own review cannot be fetched", async () => {
    mockHasReviewed = true;
    mockGetOwnReview.mockRejectedValue(new Error("offline"));
    await renderWithProviders(<UserRating trail={trail()} />);
    await user.press(screen.getByText("Betygsatt"));

    expect(screen.queryByTestId("add-review")).not.toBeOnTheScreen();
  });

  it("opens a new review when the cached rating is stale and the review is gone", async () => {
    mockHasReviewed = true;
    mockGetOwnReview.mockRejectedValue(new ApiError("not found", 404));
    mockHasReviewedTrailApi.mockResolvedValue(false);
    await renderWithProviders(<UserRating trail={trail()} />);
    await user.press(screen.getByText("Betygsatt"));

    expect(screen.getByTestId("add-review")).toHaveTextContent(`${TRAIL_ID}|Kronängsleden|4.2`);
    expect(screen.getByTestId("add-review")).not.toHaveTextContent("|r1");
  });

  it("keeps the edited review in the form while it closes", async () => {
    mockHasReviewed = true;
    mockGetOwnReview.mockResolvedValue(review());
    await renderWithProviders(<UserRating trail={trail()} />);
    await user.press(screen.getByText("Betygsatt"));
    mockModalProps.mockClear();

    await user.press(screen.getByTestId("add-review"));

    const closing = mockModalProps.mock.calls.filter(([props]: [{ visible: boolean }]) => !props.visible);
    expect(closing.length).toBeGreaterThan(0);
    for (const [props] of closing) expect(props).toEqual({ visible: false, review: review() });
  });

  it("opens a new review, not the old one, once a deleted review is no longer counted", async () => {
    mockHasReviewed = true;
    mockGetOwnReview.mockResolvedValue(review());
    const { rerender } = await renderWithProviders(<UserRating trail={trail()} />);
    await user.press(screen.getByText("Betygsatt"));
    await user.press(screen.getByTestId("add-review"));

    mockHasReviewed = false;
    await rerender(<UserRating trail={trail()} />);
    await user.press(screen.getByText("Betygsätt"));

    expect(screen.getByTestId("add-review")).toHaveTextContent(`${TRAIL_ID}|Kronängsleden|4.2`);
    expect(screen.getByTestId("add-review")).not.toHaveTextContent("|r1");
  });

  it("treats an unknown review state as not yet rated", async () => {
    mockHasReviewed = undefined;
    await renderWithProviders(<UserRating trail={trail()} />);
    await user.press(screen.getByText("Betygsätt"));

    expect(screen.getByTestId("add-review")).toBeOnTheScreen();
  });
});
