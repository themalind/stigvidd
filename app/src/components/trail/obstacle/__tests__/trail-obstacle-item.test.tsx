// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { deferred } from "@/test/deferred";
import { trailObstacle } from "@/test/fixtures/trail";
import { addSolvedVote, deleteSolvedVote, deleteTrailObstacle } from "@/api/trail-obstacles";
import TrailObstacleItem from "@/components/trail/obstacle/trail-obstacle-item";
import { AppDarkTheme, AppDefaultTheme } from "@/constants/theme";
import { TrailObstacle } from "@/data/types";
import { settle } from "@/test/flush";
import { renderWithProviders } from "@/test/render";
import { act, screen, userEvent, waitFor, within } from "@testing-library/react-native";

const user = userEvent.setup();

const mockAddVote = jest.mocked(addSolvedVote);
const mockDeleteVote = jest.mocked(deleteSolvedVote);
const mockDeleteObstacle = jest.mocked(deleteTrailObstacle);
const mockNavigate = jest.fn();

jest.mock("@/api/trail-obstacles");

let mockIsAuthenticated = true;
jest.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ isAuthenticated: mockIsAuthenticated }),
}));

let mockDismissReport: () => void = () => {};
let mockDismissUpdate: () => void = () => {};

// The report form is a modal with its own suite; what this item decides is what it opens.
jest.mock("@/components/report/report-content-form", () => {
  const { Text } = jest.requireActual("react-native");
  const ReactActual = jest.requireActual("react");
  return {
    __esModule: true,
    default: ({
      visible,
      contentType,
      contentIdentifier,
      onDismiss,
    }: {
      visible: boolean;
      contentType: string;
      contentIdentifier: string;
      onDismiss: () => void;
    }) => {
      mockDismissReport = onDismiss;
      return visible
        ? ReactActual.createElement(Text, { testID: "report-form" }, `${contentType}:${contentIdentifier}`)
        : null;
    },
  };
});

jest.mock("@/atoms/user-atoms", () => {
  const { atom } = jest.requireActual("jotai");
  return { stigviddUserAtom: atom({ data: { identifier: "me" } }) };
});

jest.mock("expo-router", () => ({
  router: { navigate: (...args: unknown[]) => mockNavigate(...args) },
}));

let mockWriteBlocked: "banned" | null = null;
jest.mock("@/hooks/auth/useCanWrite", () => ({
  useCanWrite: () => ({ canWrite: mockWriteBlocked === null, reason: mockWriteBlocked }),
}));

// The update form is a modal with its own suite; what this item decides is what it opens with.
jest.mock("@/components/trail/obstacle/trail-obstacle-update-form", () => {
  const { Text } = jest.requireActual("react-native");
  const ReactActual = jest.requireActual("react");
  return {
    __esModule: true,
    default: ({
      visible,
      obstacleIdentifier,
      trailIdentifier,
      initialDescription,
      initialIssueType,
      onDismiss,
    }: {
      visible: boolean;
      obstacleIdentifier: string;
      trailIdentifier: string;
      initialDescription: string;
      initialIssueType: string;
      onDismiss: () => void;
    }) => {
      mockDismissUpdate = onDismiss;
      return visible
        ? ReactActual.createElement(
            Text,
            { testID: "update-form" },
            `${obstacleIdentifier}|${trailIdentifier}|${initialDescription}|${initialIssueType}`,
          )
        : null;
    },
  };
});

const TRAIL_ID = "0a5f0f5e-1f65-4a52-9a2e-1e35a1c9c7b1";
const OBSTACLE_ID = "b7e1a3d2-8c44-4a1f-9f21-5c6d7e8f9a01";

function obstacle(overrides: Partial<TrailObstacle> = {}) {
  return trailObstacle({ identifier: OBSTACLE_ID, ...overrides });
}

const onCloseModal = jest.fn();

function show(o: TrailObstacle = obstacle(), theme: typeof AppDefaultTheme | typeof AppDarkTheme = AppDefaultTheme) {
  return renderWithProviders(
    <TrailObstacleItem obstacle={o} trailIdentifier={TRAIL_ID} onCloseModal={onCloseModal} />,
    { theme },
  );
}

async function press(name: string) {
  await user.press(screen.getByRole("button", { name }));
}

beforeEach(() => {
  mockIsAuthenticated = true;
  mockWriteBlocked = null;
  mockAddVote.mockResolvedValue({ success: true });
  mockDeleteVote.mockResolvedValue({ success: true });
  mockDeleteObstacle.mockResolvedValue({ success: true });
});

it("shows the category, the description and the day it was reported", async () => {
  await show();

  expect(screen.getByText("Nedfallet träd")).toBeOnTheScreen();
  expect(screen.getByText("Ett träd ligger över spången.")).toBeOnTheScreen();
  expect(screen.getByText("2026-04-12")).toBeOnTheScreen();
});

// The description is cleared rather than the report deleted when it is moderated away.
it("says the description is gone rather than leaving the field blank", async () => {
  await show(obstacle({ description: "" }));

  expect(screen.getByText("Beskrivningen är borttagen")).toBeOnTheScreen();
});

const PHOTO = { identifier: "img-1", imageUrl: "https://media.stigvidd.se/obstacles/tree.jpg" };

it("shows the photos beside the description", async () => {
  await show(obstacle({ images: [PHOTO] }));

  expect(screen.getByText("Ett träd ligger över spången.")).toBeOnTheScreen();
  expect(screen.getAllByTestId("image-strip-thumb")).toHaveLength(1);
});

it("shows only the photo when the reporter wrote no text", async () => {
  await show(obstacle({ description: "", images: [PHOTO] }));

  expect(screen.getAllByTestId("image-strip-thumb")).toHaveLength(1);
  expect(screen.queryByText("Beskrivning")).not.toBeOnTheScreen();
  expect(screen.queryByText("Beskrivningen är borttagen")).not.toBeOnTheScreen();
});

it("shows no photo strip for an obstacle from an API without images", async () => {
  await show(obstacle({ images: undefined }));

  expect(screen.queryByTestId("image-strip")).not.toBeOnTheScreen();
});

it("falls back to the catch-all category for a type the app does not know", async () => {
  await show(obstacle({ issueType: "Meteorstrike" }));

  expect(screen.getByText("Annat")).toBeOnTheScreen();
});

it("counts the votes towards the three that clear the warning", async () => {
  await show(
    obstacle({
      solvedVotes: [
        { userIdentifier: "a", trailObstacleIdentifier: OBSTACLE_ID },
        { userIdentifier: "b", trailObstacleIdentifier: OBSTACLE_ID },
      ],
    }),
  );

  expect(screen.getByText("2/3")).toBeOnTheScreen();
});

it("counts the votes of people this reader blocked, which the server leaves out of the list", async () => {
  await show(
    obstacle({
      solvedVotes: [{ userIdentifier: "a", trailObstacleIdentifier: OBSTACLE_ID }],
      solvedVoteCount: 2,
    }),
  );

  expect(screen.getByText("2/3")).toBeOnTheScreen();
});

// keep-comment: the map card has no explanation above it, so a bare "1/3" there would say nothing
it("names what the count counts, also for the reporter who cannot vote", async () => {
  await show(obstacle({ userIdentifier: "me" }));

  expect(screen.getByTestId("obstacle-solved")).toHaveTextContent(/^Inte kvar\?\s*0\/3$/);
});

// keep-comment: on the map card this button is the only explanation of the count
it("explains the count from its info button, with the obstacle list's own text", async () => {
  await show(obstacle());

  await user.press(screen.getByLabelText("Är hindret inte kvar?"));

  expect(screen.getByTestId("info-dialog")).toHaveTextContent(/3 bekräftelser eller 30 dagar/);
});

it("leaves the info button out where the count is already explained, and still names it", async () => {
  await renderWithProviders(
    <TrailObstacleItem
      obstacle={obstacle()}
      trailIdentifier={TRAIL_ID}
      onCloseModal={onCloseModal}
      explainVotes={false}
    />,
  );

  expect(screen.queryByLabelText("Är hindret inte kvar?")).not.toBeOnTheScreen();
  expect(screen.getByTestId("obstacle-solved")).toHaveTextContent(/^Inte kvar\?\s*0\/3$/);
});

it("counts an obstacle nobody has voted on as zero", async () => {
  await show(obstacle({ solvedVotes: undefined }));

  expect(screen.getByText("0/3")).toBeOnTheScreen();
});

it("lets the reporter edit and delete, and not vote on their own report", async () => {
  await show(obstacle({ userIdentifier: "me" }));

  expect(screen.getByTestId("icon-edit")).toBeOnTheScreen();
  expect(screen.getByTestId("icon-delete-outline")).toBeOnTheScreen();
  expect(screen.queryByTestId("icon-radio-button-unchecked")).not.toBeOnTheScreen();
});

it("lets everyone else vote, and not edit or delete", async () => {
  await show();

  expect(screen.getByTestId("icon-radio-button-unchecked")).toBeOnTheScreen();
  expect(screen.queryByTestId("icon-edit")).not.toBeOnTheScreen();
  expect(screen.queryByTestId("icon-delete-outline")).not.toBeOnTheScreen();
});

it("names its icon-only buttons for screen readers", async () => {
  await show(obstacle({ userIdentifier: "me" }));
  expect(screen.getByRole("button", { name: "Redigera hinder" })).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Ta bort hinder" })).toBeOnTheScreen();

  await show();
  expect(screen.getByRole("button", { name: "Rapportera hinder" })).toBeOnTheScreen();
});

// userIdentifier is null once the reporter has deleted their account: nobody owns it then.
it("gives an orphaned report no owner actions", async () => {
  await show(obstacle({ userIdentifier: null }));

  expect(screen.queryByTestId("icon-edit")).not.toBeOnTheScreen();
  expect(screen.getByTestId("icon-radio-button-unchecked")).toBeOnTheScreen();
});

it("asks an anonymous visitor to log in instead of registering a vote", async () => {
  mockIsAuthenticated = false;
  await show();

  await press("Markera hindret som löst");

  expect(screen.getByText("Du behöver vara inloggad för att markera ett hinder som löst.")).toBeOnTheScreen();
  expect(mockAddVote).not.toHaveBeenCalled();
});

// The dialog sits inside a modal that has to close before the login screen can be seen.
it("closes the obstacle modal on the way to the login screen", async () => {
  mockIsAuthenticated = false;
  await show();

  await press("Markera hindret som löst");
  await user.press(screen.getByText("Logga in"));

  expect(onCloseModal).toHaveBeenCalled();
  expect(mockNavigate).toHaveBeenCalledWith("/(tabs)/(profile-stack)/login");
});

it("confirms before marking an obstacle as solved", async () => {
  await show();

  await press("Markera hindret som löst");

  expect(screen.getByText("Hinder åtgärdat")).toBeOnTheScreen();
  expect(mockAddVote).not.toHaveBeenCalled();
});

it("registers the vote on this obstacle once confirmed", async () => {
  await show();

  await press("Markera hindret som löst");
  await user.press(screen.getByText("Ok"));

  expect(mockAddVote).toHaveBeenCalledWith(OBSTACLE_ID);
});

it("registers nothing when the confirmation is cancelled, and closes the dialog", async () => {
  await show();

  await press("Markera hindret som löst");
  await user.press(screen.getByText("Avbryt"));
  await waitFor(() => expect(screen.queryByText("Hinder åtgärdat")).not.toBeOnTheScreen());

  expect(mockAddVote).not.toHaveBeenCalled();
  expect(screen.queryByText("Hinder åtgärdat")).not.toBeOnTheScreen();
});

it("marks the obstacle as one you have already voted on", async () => {
  await show(obstacle({ solvedVotes: [{ userIdentifier: "me", trailObstacleIdentifier: OBSTACLE_ID }] }));

  expect(screen.getByTestId("icon-check-circle")).toBeOnTheScreen();
  expect(screen.queryByTestId("icon-radio-button-unchecked")).not.toBeOnTheScreen();
});

// Someone else's vote is not yours: the button still offers to add one.
it("does not treat another user's vote as yours", async () => {
  await show(obstacle({ solvedVotes: [{ userIdentifier: "not-me", trailObstacleIdentifier: OBSTACLE_ID }] }));

  expect(screen.getByTestId("icon-radio-button-unchecked")).toBeOnTheScreen();
});

it("takes back your vote after confirming, rather than voting twice", async () => {
  await show(obstacle({ solvedVotes: [{ userIdentifier: "me", trailObstacleIdentifier: OBSTACLE_ID }] }));

  await press("Ta bort markering");
  expect(screen.getByText("Ta bort markering")).toBeOnTheScreen();

  await user.press(screen.getByText("Ta bort"));

  expect(mockDeleteVote).toHaveBeenCalledWith(OBSTACLE_ID);
  expect(mockAddVote).not.toHaveBeenCalled();
});

it("keeps your vote when you back out of taking it back", async () => {
  await show(obstacle({ solvedVotes: [{ userIdentifier: "me", trailObstacleIdentifier: OBSTACLE_ID }] }));

  await press("Ta bort markering");
  await user.press(screen.getByText("Avbryt"));
  await waitFor(() => expect(screen.queryByText("Ta bort markering")).not.toBeOnTheScreen());

  expect(mockDeleteVote).not.toHaveBeenCalled();
  expect(screen.queryByText("Ta bort markering")).not.toBeOnTheScreen();
});

it("warns that deleting the report cannot be undone", async () => {
  await show(obstacle({ userIdentifier: "me" }));

  await press("Ta bort hinder");

  expect(screen.getByText("Är du säker på att du vill ta bort den här rapporten?")).toBeOnTheScreen();
  expect(within(screen.getByTestId("alert-dialog-warning")).getByText("Går inte att ångra")).toBeOnTheScreen();
  expect(mockDeleteObstacle).not.toHaveBeenCalled();
});

it("deletes the report it was opened on once confirmed", async () => {
  await show(obstacle({ userIdentifier: "me" }));

  await press("Ta bort hinder");
  await user.press(screen.getByText("Ta bort"));

  expect(mockDeleteObstacle).toHaveBeenCalledWith(OBSTACLE_ID);
});

it("deletes nothing when the confirmation is cancelled, and closes the dialog", async () => {
  await show(obstacle({ userIdentifier: "me" }));

  await press("Ta bort hinder");
  await user.press(screen.getByText("Avbryt"));
  await waitFor(() => expect(screen.queryByText("Åtgärden kan inte ångras.")).not.toBeOnTheScreen());

  expect(mockDeleteObstacle).not.toHaveBeenCalled();
  expect(screen.queryByText("Åtgärden kan inte ångras.")).not.toBeOnTheScreen();
});

describe("a banned account", () => {
  beforeEach(() => {
    mockWriteBlocked = "banned";
  });

  it("is told why instead of being asked to confirm a vote", async () => {
    await show();

    await press("Markera hindret som löst");

    expect(screen.getByText("Du har blivit avstängd")).toBeOnTheScreen();
    expect(screen.queryByText("Hinder åtgärdat")).not.toBeOnTheScreen();
  });

  it("can still take back a vote it already cast", async () => {
    await show(obstacle({ solvedVotes: [{ userIdentifier: "me", trailObstacleIdentifier: OBSTACLE_ID }] }));

    await press("Ta bort markering");

    expect(screen.getByText("Ta bort markering")).toBeOnTheScreen();
  });

  it("is told why instead of opening the edit form", async () => {
    await show(obstacle({ userIdentifier: "me" }));

    await press("Redigera hinder");

    expect(screen.getByText("Du har blivit avstängd")).toBeOnTheScreen();
    expect(screen.queryByTestId("update-form")).not.toBeOnTheScreen();
  });
});

it("opens the edit form on this report, filled in with what it says now", async () => {
  await show(obstacle({ userIdentifier: "me" }));

  expect(screen.queryByTestId("update-form")).not.toBeOnTheScreen();

  await press("Redigera hinder");

  expect(screen.getByTestId("update-form")).toHaveTextContent(
    `${OBSTACLE_ID}|${TRAIL_ID}|Ett träd ligger över spången.|FallenTree`,
  );
});

it("closes the edit form when it is done, but not a dialog opened since", async () => {
  await show(obstacle({ userIdentifier: "me" }));

  await press("Redigera hinder");
  await act(() => mockDismissUpdate());
  expect(screen.queryByTestId("update-form")).not.toBeOnTheScreen();

  await press("Ta bort hinder");
  await act(() => mockDismissUpdate());
  await user.press(screen.getByTestId("alert-dialog-confirm"));
  expect(mockDeleteObstacle).toHaveBeenCalledTimes(1);
});

it("closes the report form when it is done, but not a dialog opened since", async () => {
  await show();

  await press("Rapportera hinder");
  await act(() => mockDismissReport());
  expect(screen.queryByTestId("report-form")).not.toBeOnTheScreen();

  await press("Markera hindret som löst");
  await act(() => mockDismissReport());
  await user.press(screen.getByTestId("alert-dialog-confirm"));
  expect(mockAddVote).toHaveBeenCalledTimes(1);
});

// A second press while the vote is in flight would send it twice.
it("greys the vote button out while the vote is on its way", async () => {
  const response = deferred<{ success: boolean }>();
  mockAddVote.mockReturnValue(response.promise);
  await show();

  await press("Markera hindret som löst");
  await user.press(screen.getByText("Ok"));

  expect(screen.getByTestId("icon-radio-button-unchecked").props.color).toBe(AppDefaultTheme.colors.outline);
  expect(screen.getByTestId("vote-button").props.accessibilityState).toMatchObject({ disabled: true });
  await user.press(screen.getByRole("button", { name: "Markera hindret som löst" }));
  expect(mockAddVote).toHaveBeenCalledTimes(1);

  response.resolve({ success: true });
  await settle();
});

it("draws the vote button in the accent colour until it is pressed", async () => {
  await show();

  expect(screen.getByTestId("icon-radio-button-unchecked").props.color).toBe(AppDefaultTheme.colors.tertiary);
});

it("sits in a rounded, outlined card, in both themes", async () => {
  const light = await show();

  expect(screen.getByTestId("obstacle-card")).toHaveStyle({
    borderWidth: 1,
    borderRadius: 5,
    padding: 12,
    borderColor: AppDefaultTheme.colors.outlineVariant,
  });
  await light.unmount();

  await show(obstacle(), AppDarkTheme);

  expect(screen.getByTestId("obstacle-card")).toHaveStyle({ borderColor: AppDarkTheme.colors.outlineVariant });
});

it("drops its own outline inside a card that already draws one", async () => {
  await renderWithProviders(<TrailObstacleItem obstacle={obstacle()} trailIdentifier={TRAIL_ID} outlined={false} />);

  const card = screen.getByTestId("obstacle-card");
  expect(card).toHaveStyle({ padding: 12 });
  expect(card).not.toHaveStyle({ borderWidth: 1 });
});

it("offers to report someone else's obstacle, and opens the form on that obstacle", async () => {
  await show();

  await press("Rapportera hinder");

  expect(screen.getByTestId("report-form")).toHaveTextContent(`TrailObstacle:${OBSTACLE_ID}`);
});

// Reports stored before the form trimmed carry trailing newlines, which render as blank
// lines and leave a gap between the description and the date.
// The default matcher collapses whitespace, so the raw string is what has to be asserted.
it("draws a stored description without the blank lines around it", async () => {
  await show(obstacle({ description: "\n  Oframkomligt pga lerhav\n\n\n" }));

  const verbatim = { normalizer: (text: string) => text };

  expect(screen.getByText("Oframkomligt pga lerhav", verbatim)).toBeOnTheScreen();
});

// Reporting is one action wherever it appears, so the obstacle uses the review's icon.
it("reports with the same icon as a review report", async () => {
  await show();

  expect(screen.getByTestId("icon-alert-circle")).toBeOnTheScreen();
  expect(screen.queryByTestId("icon-flag")).not.toBeOnTheScreen();
});

it("puts the report button in the header, not beside the vote", async () => {
  await show();

  expect(within(screen.getByTestId("obstacle-header")).getByTestId("report-obstacle-button")).toBeOnTheScreen();
  expect(within(screen.getByTestId("obstacle-solved")).queryByTestId("report-obstacle-button")).not.toBeOnTheScreen();
});

// Nobody reports their own report; the owner gets edit and delete instead.
it("offers the owner no report button", async () => {
  await show(obstacle({ userIdentifier: "me" }));

  expect(screen.queryByTestId("report-obstacle-button")).not.toBeOnTheScreen();
});

it("asks a signed-out visitor to sign in instead of opening the form", async () => {
  mockIsAuthenticated = false;
  await show();

  await press("Rapportera hinder");

  expect(screen.queryByTestId("report-form")).not.toBeOnTheScreen();
  expect(screen.getByText("Du är inte inloggad")).toBeOnTheScreen();
});
