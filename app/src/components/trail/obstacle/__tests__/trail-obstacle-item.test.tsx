// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import TrailObstacleItem from "@/components/trail/obstacle/trail-obstacle-item";
import { AppDarkTheme, AppDefaultTheme } from "@/constants/theme";
import { TrailObstacle } from "@/data/types";
import { flushUntilGone, settle } from "@/test/flush";
import { renderWithProviders } from "@/test/render";
import { act, fireEvent, screen, within } from "@testing-library/react-native";

const mockAddVote = jest.fn();
const mockDeleteVote = jest.fn();
const mockDeleteObstacle = jest.fn();
const mockNavigate = jest.fn();

jest.mock("@/api/trail-obstacles", () => ({
  addSolvedVote: (...args: unknown[]) => mockAddVote(...args),
  deleteSolvedVote: (...args: unknown[]) => mockDeleteVote(...args),
  deleteTrailObstacle: (...args: unknown[]) => mockDeleteObstacle(...args),
}));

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

function obstacle(overrides: Partial<TrailObstacle> = {}): TrailObstacle {
  return {
    identifier: OBSTACLE_ID,
    userIdentifier: "someone-else",
    description: "Ett träd ligger över spången.",
    issueType: "FallenTree",
    createdAt: "2026-04-12T08:30:00Z",
    solvedVotes: [],
    ...overrides,
  };
}

const onCloseModal = jest.fn();

function show(o: TrailObstacle = obstacle(), theme: typeof AppDefaultTheme | typeof AppDarkTheme = AppDefaultTheme) {
  return renderWithProviders(
    <TrailObstacleItem obstacle={o} trailIdentifier={TRAIL_ID} onCloseModal={onCloseModal} />,
    { theme },
  );
}

async function press(testID: string) {
  await fireEvent.press(screen.getByTestId(testID));
  await settle();
}

beforeEach(() => {
  jest.clearAllMocks();
  mockIsAuthenticated = true;
  mockWriteBlocked = null;
  mockAddVote.mockResolvedValue({ success: true });
  mockDeleteVote.mockResolvedValue({ success: true });
  mockDeleteObstacle.mockResolvedValue({ success: true });
});

it("shows the category, the description and the day it was reported", async () => {
  await show();

  expect(screen.getByText("Nedfallet träd")).toBeTruthy();
  expect(screen.getByText("Ett träd ligger över spången.")).toBeTruthy();
  expect(screen.getByText("2026-04-12")).toBeTruthy();
});

// The description is cleared rather than the report deleted when it is moderated away.
it("says the description is gone rather than leaving the field blank", async () => {
  await show(obstacle({ description: "" }));

  expect(screen.getByText("Beskrivningen är borttagen")).toBeTruthy();
});

const PHOTO = { identifier: "img-1", imageUrl: "https://media.stigvidd.se/obstacles/tree.jpg" };

it("shows the photos beside the description", async () => {
  await show(obstacle({ images: [PHOTO] }));

  expect(screen.getByText("Ett träd ligger över spången.")).toBeTruthy();
  expect(screen.getAllByTestId("image-strip-thumb")).toHaveLength(1);
});

it("shows only the photo when the reporter wrote no text", async () => {
  await show(obstacle({ description: "", images: [PHOTO] }));

  expect(screen.getAllByTestId("image-strip-thumb")).toHaveLength(1);
  expect(screen.queryByText("Beskrivning")).toBeNull();
  expect(screen.queryByText("Beskrivningen är borttagen")).toBeNull();
});

it("shows no photo strip for an obstacle from an API without images", async () => {
  await show(obstacle({ images: undefined }));

  expect(screen.queryByTestId("image-strip")).toBeNull();
});

it("falls back to the catch-all category for a type the app does not know", async () => {
  await show(obstacle({ issueType: "Meteorstrike" }));

  expect(screen.getByText("Annat")).toBeTruthy();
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

  expect(screen.getByText("2/3")).toBeTruthy();
});

it("counts the votes of people this reader blocked, which the server leaves out of the list", async () => {
  await show(
    obstacle({
      solvedVotes: [{ userIdentifier: "a", trailObstacleIdentifier: OBSTACLE_ID }],
      solvedVoteCount: 2,
    }),
  );

  expect(screen.getByText("2/3")).toBeTruthy();
});

// keep-comment: the map card has no explanation above it, so a bare "1/3" there would say nothing
it("names what the count counts, also for the reporter who cannot vote", async () => {
  await show(obstacle({ userIdentifier: "me" }));

  expect(screen.getByTestId("obstacle-solved")).toHaveTextContent(/^Inte kvar\?\s*0\/3$/);
});

// keep-comment: on the map card this button is the only explanation of the count
it("explains the count from its info button, with the obstacle list's own text", async () => {
  await show(obstacle());

  await fireEvent.press(screen.getByLabelText("Är hindret inte kvar?"));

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

  expect(screen.queryByLabelText("Är hindret inte kvar?")).toBeNull();
  expect(screen.getByTestId("obstacle-solved")).toHaveTextContent(/^Inte kvar\?\s*0\/3$/);
});

it("counts an obstacle nobody has voted on as zero", async () => {
  await show(obstacle({ solvedVotes: undefined }));

  expect(screen.getByText("0/3")).toBeTruthy();
});

it("lets the reporter edit and delete, and not vote on their own report", async () => {
  await show(obstacle({ userIdentifier: "me" }));

  expect(screen.getByTestId("icon-edit")).toBeTruthy();
  expect(screen.getByTestId("icon-delete-outline")).toBeTruthy();
  expect(screen.queryByTestId("icon-radio-button-unchecked")).toBeNull();
});

it("lets everyone else vote, and not edit or delete", async () => {
  await show();

  expect(screen.getByTestId("icon-radio-button-unchecked")).toBeTruthy();
  expect(screen.queryByTestId("icon-edit")).toBeNull();
  expect(screen.queryByTestId("icon-delete-outline")).toBeNull();
});

it("names its icon-only buttons for screen readers", async () => {
  await show(obstacle({ userIdentifier: "me" }));
  expect(screen.getByRole("button", { name: "Redigera hinder" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Ta bort hinder" })).toBeTruthy();

  await show();
  expect(screen.getByRole("button", { name: "Rapportera hinder" })).toBeTruthy();
});

// userIdentifier is null once the reporter has deleted their account: nobody owns it then.
it("gives an orphaned report no owner actions", async () => {
  await show(obstacle({ userIdentifier: null }));

  expect(screen.queryByTestId("icon-edit")).toBeNull();
  expect(screen.getByTestId("icon-radio-button-unchecked")).toBeTruthy();
});

it("asks an anonymous visitor to log in instead of registering a vote", async () => {
  mockIsAuthenticated = false;
  await show();

  await press("icon-radio-button-unchecked");

  expect(screen.getByText("Du behöver vara inloggad för att markera ett hinder som löst.")).toBeTruthy();
  expect(mockAddVote).not.toHaveBeenCalled();
});

// The dialog sits inside a modal that has to close before the login screen can be seen.
it("closes the obstacle modal on the way to the login screen", async () => {
  mockIsAuthenticated = false;
  await show();

  await press("icon-radio-button-unchecked");
  await fireEvent.press(screen.getByText("Logga in"));
  await settle();

  expect(onCloseModal).toHaveBeenCalled();
  expect(mockNavigate).toHaveBeenCalledWith("/(tabs)/(profile-stack)/login");
});

it("confirms before marking an obstacle as solved", async () => {
  await show();

  await press("icon-radio-button-unchecked");

  expect(screen.getByText("Hinder åtgärdat")).toBeTruthy();
  expect(mockAddVote).not.toHaveBeenCalled();
});

it("registers the vote on this obstacle once confirmed", async () => {
  await show();

  await press("icon-radio-button-unchecked");
  await fireEvent.press(screen.getByText("Ok"));
  await settle();

  expect(mockAddVote).toHaveBeenCalledWith(OBSTACLE_ID);
});

it("registers nothing when the confirmation is cancelled, and closes the dialog", async () => {
  await show();

  await press("icon-radio-button-unchecked");
  await fireEvent.press(screen.getByText("Avbryt"));
  await flushUntilGone(() => screen.queryByText("Hinder åtgärdat"));

  expect(mockAddVote).not.toHaveBeenCalled();
  expect(screen.queryByText("Hinder åtgärdat")).toBeNull();
});

it("marks the obstacle as one you have already voted on", async () => {
  await show(obstacle({ solvedVotes: [{ userIdentifier: "me", trailObstacleIdentifier: OBSTACLE_ID }] }));

  expect(screen.getByTestId("icon-check-circle")).toBeTruthy();
  expect(screen.queryByTestId("icon-radio-button-unchecked")).toBeNull();
});

// Someone else's vote is not yours: the button still offers to add one.
it("does not treat another user's vote as yours", async () => {
  await show(obstacle({ solvedVotes: [{ userIdentifier: "not-me", trailObstacleIdentifier: OBSTACLE_ID }] }));

  expect(screen.getByTestId("icon-radio-button-unchecked")).toBeTruthy();
});

it("takes back your vote after confirming, rather than voting twice", async () => {
  await show(obstacle({ solvedVotes: [{ userIdentifier: "me", trailObstacleIdentifier: OBSTACLE_ID }] }));

  await press("icon-check-circle");
  expect(screen.getByText("Ta bort markering")).toBeTruthy();

  await fireEvent.press(screen.getByText("Ta bort"));
  await settle();

  expect(mockDeleteVote).toHaveBeenCalledWith(OBSTACLE_ID);
  expect(mockAddVote).not.toHaveBeenCalled();
});

it("keeps your vote when you back out of taking it back", async () => {
  await show(obstacle({ solvedVotes: [{ userIdentifier: "me", trailObstacleIdentifier: OBSTACLE_ID }] }));

  await press("icon-check-circle");
  await fireEvent.press(screen.getByText("Avbryt"));
  await flushUntilGone(() => screen.queryByText("Ta bort markering"));

  expect(mockDeleteVote).not.toHaveBeenCalled();
  expect(screen.queryByText("Ta bort markering")).toBeNull();
});

it("warns that deleting the report cannot be undone", async () => {
  await show(obstacle({ userIdentifier: "me" }));

  await press("icon-delete-outline");

  expect(screen.getByText("Är du säker på att du vill ta bort den här rapporten?")).toBeTruthy();
  expect(within(screen.getByTestId("alert-dialog-warning")).getByText("Går inte att ångra")).toBeTruthy();
  expect(mockDeleteObstacle).not.toHaveBeenCalled();
});

it("deletes the report it was opened on once confirmed", async () => {
  await show(obstacle({ userIdentifier: "me" }));

  await press("icon-delete-outline");
  await fireEvent.press(screen.getByText("Ta bort"));
  await settle();

  expect(mockDeleteObstacle).toHaveBeenCalledWith(OBSTACLE_ID);
});

it("deletes nothing when the confirmation is cancelled, and closes the dialog", async () => {
  await show(obstacle({ userIdentifier: "me" }));

  await press("icon-delete-outline");
  await fireEvent.press(screen.getByText("Avbryt"));
  await flushUntilGone(() => screen.queryByText("Åtgärden kan inte ångras."));

  expect(mockDeleteObstacle).not.toHaveBeenCalled();
  expect(screen.queryByText("Åtgärden kan inte ångras.")).toBeNull();
});

describe("a banned account", () => {
  beforeEach(() => {
    mockWriteBlocked = "banned";
  });

  it("is told why instead of being asked to confirm a vote", async () => {
    await show();

    await press("icon-radio-button-unchecked");

    expect(screen.getByText("Du har blivit avstängd")).toBeTruthy();
    expect(screen.queryByText("Hinder åtgärdat")).toBeNull();
  });

  it("can still take back a vote it already cast", async () => {
    await show(obstacle({ solvedVotes: [{ userIdentifier: "me", trailObstacleIdentifier: OBSTACLE_ID }] }));

    await press("icon-check-circle");

    expect(screen.getByText("Ta bort markering")).toBeTruthy();
  });

  it("is told why instead of opening the edit form", async () => {
    await show(obstacle({ userIdentifier: "me" }));

    await press("icon-edit");

    expect(screen.getByText("Du har blivit avstängd")).toBeTruthy();
    expect(screen.queryByTestId("update-form")).toBeNull();
  });
});

it("opens the edit form on this report, filled in with what it says now", async () => {
  await show(obstacle({ userIdentifier: "me" }));

  expect(screen.queryByTestId("update-form")).toBeNull();

  await press("icon-edit");

  expect(screen.getByTestId("update-form")).toHaveTextContent(
    `${OBSTACLE_ID}|${TRAIL_ID}|Ett träd ligger över spången.|FallenTree`,
  );
});

it("closes the edit form when it is done, but not a dialog opened since", async () => {
  await show(obstacle({ userIdentifier: "me" }));

  await press("icon-edit");
  await act(() => mockDismissUpdate());
  expect(screen.queryByTestId("update-form")).toBeNull();

  await press("icon-delete-outline");
  await act(() => mockDismissUpdate());
  await press("alert-dialog-confirm");
  expect(mockDeleteObstacle).toHaveBeenCalledTimes(1);
});

it("closes the report form when it is done, but not a dialog opened since", async () => {
  await show();

  await press("report-obstacle-button");
  await act(() => mockDismissReport());
  expect(screen.queryByTestId("report-form")).toBeNull();

  await press("vote-button");
  await act(() => mockDismissReport());
  await press("alert-dialog-confirm");
  expect(mockAddVote).toHaveBeenCalledTimes(1);
});

// A second press while the vote is in flight would send it twice.
it("greys the vote button out while the vote is on its way", async () => {
  let release: (value: { success: boolean }) => void = () => {};
  mockAddVote.mockReturnValue(new Promise<{ success: boolean }>((resolve) => (release = resolve)));
  await show();

  await press("icon-radio-button-unchecked");
  await fireEvent.press(screen.getByText("Ok"));
  await settle();

  expect(screen.getByTestId("icon-radio-button-unchecked").props.color).toBe(AppDefaultTheme.colors.outline);
  expect(screen.getByTestId("vote-button").props.accessibilityState).toMatchObject({ disabled: true });
  await fireEvent.press(screen.getByTestId("vote-button"));
  expect(mockAddVote).toHaveBeenCalledTimes(1);

  release({ success: true });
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

  await press("report-obstacle-button");

  expect(screen.getByTestId("report-form")).toHaveTextContent(`TrailObstacle:${OBSTACLE_ID}`);
});

// Reports stored before the form trimmed carry trailing newlines, which render as blank
// lines and leave a gap between the description and the date.
// The default matcher collapses whitespace, so the raw string is what has to be asserted.
it("draws a stored description without the blank lines around it", async () => {
  await show(obstacle({ description: "\n  Oframkomligt pga lerhav\n\n\n" }));

  const verbatim = { normalizer: (text: string) => text };

  expect(screen.getByText("Oframkomligt pga lerhav", verbatim)).toBeTruthy();
});

// Reporting is one action wherever it appears, so the obstacle uses the review's icon.
it("reports with the same icon as a review report", async () => {
  await show();

  expect(screen.getByTestId("icon-alert-circle")).toBeTruthy();
  expect(screen.queryByTestId("icon-flag")).toBeNull();
});

it("puts the report button in the header, not beside the vote", async () => {
  await show();

  expect(within(screen.getByTestId("obstacle-header")).getByTestId("report-obstacle-button")).toBeTruthy();
  expect(within(screen.getByTestId("obstacle-solved")).queryByTestId("report-obstacle-button")).toBeNull();
});

// Nobody reports their own report; the owner gets edit and delete instead.
it("offers the owner no report button", async () => {
  await show(obstacle({ userIdentifier: "me" }));

  expect(screen.queryByTestId("report-obstacle-button")).toBeNull();
});

it("asks a signed-out visitor to sign in instead of opening the form", async () => {
  mockIsAuthenticated = false;
  await show();

  await press("report-obstacle-button");

  expect(screen.queryByTestId("report-form")).toBeNull();
  expect(screen.getByText("Du är inte inloggad")).toBeTruthy();
});
