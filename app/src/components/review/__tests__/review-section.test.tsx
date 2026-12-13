// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { review as baseReview } from "@/test/fixtures/review";
import ReviewSection from "@/components/review/review-section";
import { AppDarkTheme, AppDefaultTheme } from "@/constants/theme";
import { Review } from "@/data/types";
import { getAllByType } from "@/test/composites";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent, waitFor, within } from "@testing-library/react-native";
import { StarRatingDisplay } from "react-native-star-rating-widget";

const user = userEvent.setup();

const mockDelete = jest.fn();
let mockIsDeleting = false;

jest.mock("@/hooks/review/useDeleteReview", () => ({
  useDeleteReview: () => ({ mutate: mockDelete, isPending: mockIsDeleting }),
}));

let mockIsAuthenticated = true;
jest.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ isAuthenticated: mockIsAuthenticated }),
}));

// The report form is a modal with its own behaviour; what this section decides is what it
// opens, and with which content.
jest.mock("@/components/report/report-content-form", () => {
  const { Text } = jest.requireActual("react-native");
  const ReactActual = jest.requireActual("react");
  return {
    __esModule: true,
    default: ({
      visible,
      contentType,
      contentIdentifier,
    }: {
      visible: boolean;
      contentType: string;
      contentIdentifier: string;
    }) =>
      visible
        ? ReactActual.createElement(Text, { testID: "report-form" }, `${contentType}:${contentIdentifier}`)
        : null,
  };
});

jest.mock("@/atoms/user-atoms", () => {
  const { atom } = jest.requireActual("jotai");
  return { stigviddUserAtom: atom({ data: { identifier: "me" } }) };
});

// keep-comment: the strip opens a full-screen zoom viewer of its own; here only what it is handed matters
jest.mock("@/components/media/image-strip", () => {
  const { Text } = jest.requireActual("react-native");
  const ReactActual = jest.requireActual("react");
  return {
    __esModule: true,
    default: ({ images, variant }: { images: { identifier: string }[]; variant?: string }) =>
      ReactActual.createElement(
        Text,
        { testID: "image-strip" },
        `${variant ?? "card"}:${images.map((i) => i.identifier).join(",")}`,
      ),
  };
});

const TRAIL_ID = "1c9a7e52-4d3b-4d1e-9c2a-6f8b0e7a3d55";

function review(overrides: Partial<Review> = {}) {
  return baseReview({
    identifier: "r1",
    rating: 4,
    trailReview: "Fin stig, lite blöt i mitten.",
    userName: "Alva",
    createdAt: "2026-05-01T10:00:00Z",
    userIdentifier: "someone-else",
    trailIdentifier: TRAIL_ID,
    ...overrides,
  });
}

function show(reviews: Review[], theme: typeof AppDefaultTheme | typeof AppDarkTheme = AppDefaultTheme) {
  return renderWithProviders(<ReviewSection reviews={reviews} />, { theme });
}

// Each review is collapsed until its row is pressed.
async function expand(title: string) {
  await user.press(screen.getByText(title));
}

beforeEach(() => {
  mockIsDeleting = false;
  mockIsAuthenticated = true;
});

it("lists one row per review, under the name of whoever wrote it", async () => {
  await show([review({ identifier: "r1", userName: "Alva" }), review({ identifier: "r2", userName: "Bo" })]);

  expect(screen.getByText("Alva")).toBeOnTheScreen();
  expect(screen.getByText("Bo")).toBeOnTheScreen();
});

// userName is null once the author has deleted their account.
it("keeps a review whose author is gone, under a placeholder name", async () => {
  await show([review({ userName: null, userIdentifier: null })]);

  expect(screen.getByText("Borttagen användare")).toBeOnTheScreen();
});

it("shows each review's own rating without opening it", async () => {
  await show([
    review({ identifier: "r1", userName: "Alva", rating: 4 }),
    review({ identifier: "r2", userName: "Bo", rating: 2 }),
  ]);

  const stars = getAllByType(StarRatingDisplay);
  expect(stars.map((s) => s.props.rating)).toEqual([4, 2]);
});

it("keeps the review text folded away until the row is opened", async () => {
  await show([review()]);

  expect(screen.queryByText("Fin stig, lite blöt i mitten.")).not.toBeOnTheScreen();

  await expand("Alva");

  expect(screen.getByText("Fin stig, lite blöt i mitten.")).toBeOnTheScreen();
  expect(screen.getByText("2026-05-01")).toBeOnTheScreen();
});

it("opens one review without opening the others", async () => {
  await show([
    review({ identifier: "r1", userName: "Alva", trailReview: "Alvas text" }),
    review({ identifier: "r2", userName: "Bo", trailReview: "Bos text" }),
  ]);

  await expand("Alva");

  expect(screen.getByText("Alvas text")).toBeOnTheScreen();
  expect(screen.queryByText("Bos text")).not.toBeOnTheScreen();
});

it("shows the images belonging to the review", async () => {
  await show([review({ reviewImages: [{ identifier: "i1", imageUrl: "https://media/1.jpg" }] })]);

  await expand("Alva");

  expect(screen.getByTestId("image-strip")).toHaveTextContent("plain:i1");
});

it("draws no image strip for a review without pictures", async () => {
  await show([review({ reviewImages: undefined })]);

  await expand("Alva");

  expect(screen.queryByTestId("image-strip")).not.toBeOnTheScreen();
});

it("offers to report someone else's review, but not to delete it", async () => {
  await show([review({ userIdentifier: "someone-else" })]);

  await expand("Alva");

  expect(screen.getByTestId("icon-alert-circle", { includeHiddenElements: true })).toBeOnTheScreen();
  expect(screen.queryByTestId("icon-trash-can-outline", { includeHiddenElements: true })).not.toBeOnTheScreen();
});

it("offers to delete your own review, but not to report it", async () => {
  await show([review({ userIdentifier: "me" })]);

  await expand("Alva");

  expect(screen.getByTestId("icon-trash-can-outline", { includeHiddenElements: true })).toBeOnTheScreen();
  expect(screen.queryByTestId("icon-alert-circle", { includeHiddenElements: true })).not.toBeOnTheScreen();
});

// Neither action has anyone to act on once the author's account is gone.
it("offers neither action on a review whose author no longer exists", async () => {
  await show([review({ userName: null, userIdentifier: null })]);

  await expand("Borttagen användare");

  expect(screen.queryByTestId("icon-alert-circle", { includeHiddenElements: true })).not.toBeOnTheScreen();
  expect(screen.queryByTestId("icon-trash-can-outline", { includeHiddenElements: true })).not.toBeOnTheScreen();
});

describe("editing", () => {
  const onEditOwn = jest.fn();

  function showEditable(reviews: Review[]) {
    return renderWithProviders(<ReviewSection reviews={reviews} onEditOwn={onEditOwn} />);
  }

  it("offers to edit your own review", async () => {
    await showEditable([review({ userIdentifier: "me" })]);

    await expand("Alva");

    expect(screen.getByLabelText("Redigera recension")).toBeOnTheScreen();
  });

  it("does not offer to edit someone else's review", async () => {
    await showEditable([review({ userIdentifier: "someone-else" })]);

    await expand("Alva");

    expect(screen.queryByTestId("edit-review-button")).not.toBeOnTheScreen();
  });

  it("does not offer to edit a review whose author no longer exists", async () => {
    await showEditable([review({ userName: null, userIdentifier: null })]);

    await expand("Borttagen användare");

    expect(screen.queryByTestId("edit-review-button")).not.toBeOnTheScreen();
  });

  it("does not offer to edit when there is nowhere to edit it", async () => {
    await show([review({ userIdentifier: "me" })]);

    await expand("Alva");

    expect(screen.queryByTestId("edit-review-button")).not.toBeOnTheScreen();
  });

  it("asks to edit the user's own review when its pencil is pressed", async () => {
    await showEditable([
      review({ identifier: "r1", userName: "Alva" }),
      review({ identifier: "r2", userName: "Bo", userIdentifier: "me" }),
    ]);

    await expand("Bo");
    await user.press(screen.getByRole("button", { name: "Redigera recension" }));

    expect(onEditOwn).toHaveBeenCalledTimes(1);
  });

  it("marks an edited review next to its date", async () => {
    await show([review({ editedAt: "2026-06-01T08:00:00Z" })]);

    await expand("Alva");

    expect(screen.getByText("2026-05-01 · Redigerad")).toBeOnTheScreen();
  });

  it("shows only the date on a review that was never edited", async () => {
    await show([review({ editedAt: null })]);

    await expand("Alva");

    expect(screen.getByText("2026-05-01")).toBeOnTheScreen();
    expect(screen.queryByText(/Redigerad/)).not.toBeOnTheScreen();
  });
});

it("opens the report form on the review that was flagged", async () => {
  await show([review({ identifier: "r1", userName: "Alva" }), review({ identifier: "r2", userName: "Bo" })]);

  await expand("Bo");
  await user.press(screen.getByRole("button", { name: "Anmäl recension" }));

  expect(screen.getByTestId("report-form")).toHaveTextContent("Review:r2");
});

// The icon shows signed out too, because the review list is public. Pressing it has to lead
// somewhere useful rather than opening a form that cannot be submitted.
it("asks a signed-out visitor to sign in instead of opening the form", async () => {
  mockIsAuthenticated = false;
  await show([review({ userIdentifier: "someone-else" })]);

  await expand("Alva");
  await user.press(screen.getByRole("button", { name: "Anmäl recension" }));

  expect(screen.queryByTestId("report-form")).not.toBeOnTheScreen();
  expect(screen.getByText("Du är inte inloggad")).toBeOnTheScreen();
});

async function askToDelete() {
  await expand("Alva");
  await user.press(screen.getByRole("button", { name: "Ta bort recension" }));
}

it("asks before deleting, and deletes nothing until the answer comes back", async () => {
  await show([review({ userIdentifier: "me" })]);

  await askToDelete();

  const dialog = screen.getByTestId("review-delete-dialog");
  expect(within(dialog).getByText("Ta bort recension")).toBeOnTheScreen();
  expect(within(dialog).getByText("Är du säker på att du vill ta bort din recension?")).toBeOnTheScreen();
  expect(within(dialog).getByText("Går inte att ångra")).toBeOnTheScreen();
  expect(mockDelete).not.toHaveBeenCalled();
});

it("deletes this review from this trail once confirmed", async () => {
  await show([review({ identifier: "r9", userIdentifier: "me" })]);

  await askToDelete();
  await user.press(screen.getByRole("button", { name: "Ta bort" }));

  expect(mockDelete).toHaveBeenCalledWith({ reviewIdentifier: "r9", trailIdentifier: TRAIL_ID });
});

it("deletes nothing when the confirmation is cancelled", async () => {
  await show([review({ userIdentifier: "me" })]);

  await askToDelete();
  await user.press(screen.getByRole("button", { name: "Avbryt" }));
  await waitFor(() => expect(screen.queryByTestId("review-delete-dialog")).not.toBeOnTheScreen());
  expect(mockDelete).not.toHaveBeenCalled();
});

// A second press while the first delete is in flight would send it twice.
it("greys the delete out while the delete is in flight", async () => {
  mockIsDeleting = true;
  await show([review({ userIdentifier: "me" })]);

  await expand("Alva");
  const icon = screen.getByTestId("icon-trash-can-outline", { includeHiddenElements: true });
  await user.press(icon);

  expect(icon.props.color).toBe(AppDefaultTheme.colors.surfaceDisabled);
  expect(screen.queryByTestId("review-delete-dialog")).not.toBeOnTheScreen();
});

it("draws every row on the theme's surface colour", async () => {
  await show([review()]);

  expect(screen.getByText("Alva")).toHaveStyle({ backgroundColor: AppDefaultTheme.colors.surface });
});

it("draws the rows on the dark theme's surface colour too", async () => {
  await show([review()], AppDarkTheme);

  expect(screen.getByText("Alva")).toHaveStyle({ backgroundColor: AppDarkTheme.colors.surface });
});
