// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { NO_PERMISSIONS, hikingEvent } from "@/test/fixtures/event";
import { getCoordinatesByTrailIdentifier } from "@/api/trails";
import {
  acceptEventInvitation,
  getEvent,
  getEventParticipants,
  joinEvent,
  leaveEvent,
  markEventInterested,
  removeEventParticipant,
  unmarkEventInterested,
} from "@/api/events";
import { ApiError } from "@/api/core/api-error";
import { loginReturnPathAtom, userAtom } from "@/atoms/auth-atoms";
import EventDetailsScreen from "@/components/event/event-details-screen";
import { EVENTS_TAB_ROUTES } from "@/components/event/event-routes";
import { EventParticipants, HikingEvent } from "@/data/types";
import { settle } from "@/test/flush";
import { SCREEN_PADDING } from "@/constants/constants";
import { defined } from "@/test/defined";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent, waitFor, within } from "@testing-library/react-native";

const user = userEvent.setup();

const mockGetEvent = jest.mocked(getEvent);
const mockGetParticipants = jest.mocked(getEventParticipants);
const mockJoin = jest.mocked(joinEvent);
const mockAccept = jest.mocked(acceptEventInvitation);
const mockRemove = jest.mocked(removeEventParticipant);
const mockLeave = jest.mocked(leaveEvent);
const mockMarkInterested = jest.mocked(markEventInterested);
const mockUnmarkInterested = jest.mocked(unmarkEventInterested);
const mockNavigate = jest.fn();
const mockBack = jest.fn();

jest.mock("@/api/events");

jest.mock("@/utils/navigation", () => ({ guardedNavigate: (fn: () => void) => fn() }));

const mockTrailCoordinates = jest.mocked(getCoordinatesByTrailIdentifier);
jest.mock("@/api/trails");

jest.mock("@/api/friends", () => ({ getFriends: () => Promise.resolve([]), searchUsers: () => Promise.resolve([]) }));

jest.mock("@/api/content-reports", () => ({
  getReportReasons: () => Promise.resolve(["Spam"]),
  createContentReport: jest.fn(),
}));

const mockOpenTabStart = jest.fn();
jest.mock("@/hooks/useOpenTabStart", () => ({ useOpenTabStart: () => mockOpenTabStart }));

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ identifier: "e1" }),
  router: {
    navigate: (...args: unknown[]) => mockNavigate(...args),
    back: (...args: unknown[]) => mockBack(...args),
    canGoBack: () => true,
  },
  usePathname: () => "/events/event/e1",
}));

let mockSignedIn = true;
jest.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ isAuthenticated: mockSignedIn, logout: jest.fn() }),
}));

jest.mock("@/atoms/user-atoms", () => {
  const { atom } = jest.requireActual("jotai");
  return { stigviddUserAtom: atom({ data: { identifier: "me", nickName: "jag" } }) };
});

function outsiders(): EventParticipants {
  return { participantCount: 3, interestedCount: 1, participants: null, invited: null };
}

async function show(event: HikingEvent | Error, participants: EventParticipants = outsiders()) {
  if (event instanceof Error) mockGetEvent.mockRejectedValue(event);
  else mockGetEvent.mockResolvedValue(event);
  mockGetParticipants.mockResolvedValue(participants);
  const rendered = await renderWithProviders(<EventDetailsScreen routes={EVENTS_TAB_ROUTES} />, {
    initialAtoms: mockSignedIn ? [[userAtom, { id: "u1", email: "a@b.se", username: "jag" }]] : [],
  });
  await waitFor(() => expect(mockGetEvent).toHaveBeenCalled());
  await waitFor(() => expect(screen.queryByTestId("loading-indicator")).not.toBeOnTheScreen());
  return rendered;
}

beforeEach(() => {
  mockSignedIn = true;
  mockJoin.mockResolvedValue(undefined);
  mockAccept.mockResolvedValue(undefined);
  mockRemove.mockResolvedValue(undefined);
  mockLeave.mockResolvedValue(undefined);
  mockTrailCoordinates.mockResolvedValue({
    coordinates: JSON.stringify([
      { latitude: 57.72, longitude: 12.94 },
      { latitude: 57.73, longitude: 12.95 },
    ]),
  });
});

describe("EventDetailsScreen", () => {
  it("shows the gone screen, not the generic error, when the event answers 404", async () => {
    await show(new ApiError("HTTP error: getEvent: 404", 404, "event_gone"));

    await screen.findByTestId("event-gone");
    expect(screen.getByText("Evenemanget finns inte längre")).toBeOnTheScreen();
  });

  it("keeps the way back on the error screen of an event that failed to load", async () => {
    await show(new ApiError("HTTP error: getEvent: 401", 401));

    await screen.findByText("Försök igen");
    expect(screen.getByTestId("back-button")).toBeOnTheScreen();
  });

  it("uses the shared header, with the event's title, share and the menu on the bar", async () => {
    await show(hikingEvent());
    await screen.findByTestId("event-top-bar");

    expect(screen.getByRole("header", { name: "Kvällsvandring Rya åsar" }).props.numberOfLines).toBe(1);
    expect(screen.getByTestId("event-top-bar")).toHaveStyle({ paddingHorizontal: SCREEN_PADDING });
    expect(within(screen.getByTestId("event-top-bar-bar")).getByTestId("back-button")).toBeOnTheScreen();
  });

  it("joins an open event from the action bar", async () => {
    await show(hikingEvent({ permissions: { ...NO_PERMISSIONS, canJoin: true, canMarkInterested: true } }));
    await screen.findByText("Gå med");

    await user.press(screen.getByText("Gå med"));
    await waitFor(() => expect(mockJoin).toHaveBeenCalled());

    expect(mockJoin).toHaveBeenCalledWith("e1");
  });

  it("shows an open event signed out, and asks for a login on join, returning here after it", async () => {
    mockSignedIn = false;
    const { store } = await show(
      hikingEvent({ permissions: { ...NO_PERMISSIONS, canJoin: true, canMarkInterested: true } }),
    );
    await screen.findByText("Gå med");

    expect(screen.getByRole("header", { name: "Kvällsvandring Rya åsar" })).toBeOnTheScreen();
    expect(mockGetParticipants).not.toHaveBeenCalled();

    await user.press(screen.getByText("Gå med"));
    expect(screen.getByTestId("not-authenticated-dialog")).toBeOnTheScreen();
    await user.press(screen.getByText("Logga in"));

    expect(mockJoin).not.toHaveBeenCalled();
    expect(mockOpenTabStart).toHaveBeenCalledWith("/(tabs)/(profile-stack)/login");
    expect(store.get(loginReturnPathAtom)).toBe("/events/event/e1");
  });

  it("asks a signed-out user for a login on interested too", async () => {
    mockSignedIn = false;
    await show(hikingEvent({ permissions: { ...NO_PERMISSIONS, canJoin: true, canMarkInterested: true } }));
    await screen.findByText("Intresserad");

    await user.press(screen.getByText("Intresserad"));

    expect(screen.getByTestId("not-authenticated-dialog")).toBeOnTheScreen();
  });

  it("shows Interested as an empty tree that marks the event", async () => {
    mockMarkInterested.mockResolvedValue(undefined);
    await show(hikingEvent({ permissions: { ...NO_PERMISSIONS, canMarkInterested: true } }));
    await screen.findByTestId("event-interested");

    expect(screen.getByLabelText("Intresserad")).toBeOnTheScreen();
    expect(screen.queryByText("Inte intresserad")).not.toBeOnTheScreen();
    expect(screen.queryByTestId("event-interested-on")).not.toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "Intresserad" }));
    await waitFor(() => expect(mockMarkInterested).toHaveBeenCalled());
    expect(mockMarkInterested).toHaveBeenCalledWith("e1");
    expect(mockUnmarkInterested).not.toHaveBeenCalled();
  });

  it("keeps the label once interested, says it is selected, and unmarks on a second press", async () => {
    mockUnmarkInterested.mockResolvedValue(undefined);
    await show(hikingEvent({ myStatus: "Interested", permissions: { ...NO_PERMISSIONS, canMarkInterested: true } }));
    await screen.findByTestId("event-interested");

    expect(screen.getByText("Intresserad")).toBeOnTheScreen();
    expect(screen.getByLabelText("Intresserad, vald. Tryck för att ta bort.")).toBeOnTheScreen();
    expect(screen.getByTestId("event-interested-on")).toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "Intresserad, vald. Tryck för att ta bort." }));
    await waitFor(() => expect(mockUnmarkInterested).toHaveBeenCalled());
    expect(mockUnmarkInterested).toHaveBeenCalledWith("e1");
    expect(mockMarkInterested).not.toHaveBeenCalled();
  });

  it("puts Accept in place of Join for an invitee", async () => {
    await show(
      hikingEvent({ visibility: "Private", hasPendingInvite: true, permissions: { ...NO_PERMISSIONS, canJoin: true } }),
    );
    await screen.findByTestId("event-invite-banner");

    expect(screen.queryByTestId("event-action-bar")).not.toBeOnTheScreen();
    await user.press(screen.getByText("Tacka ja"));
    await waitFor(() => expect(mockAccept).toHaveBeenCalled());
    expect(mockAccept).toHaveBeenCalledWith("e1");
  });

  it("shows a disabled Full in place of Join on a full event, keeping Interested", async () => {
    await show(
      hikingEvent({
        participantCount: 15,
        maxParticipants: 15,
        permissions: { ...NO_PERMISSIONS, canMarkInterested: true },
      }),
    );
    await screen.findByTestId("event-action-bar");

    expect(screen.getByTestId("event-full")).toBeDisabled();
    expect(screen.queryByText("Gå med")).not.toBeOnTheScreen();
    expect(screen.getByText("Intresserad")).toBeOnTheScreen();
  });

  it("shows no Full to someone who already joined a full event", async () => {
    await show(hikingEvent({ participantCount: 15, maxParticipants: 15, myStatus: "Joined" }));
    await screen.findByTestId("event-action-bar");

    expect(screen.queryByTestId("event-full")).not.toBeOnTheScreen();
    expect(screen.getByText("Lämna")).toBeOnTheScreen();
  });

  it("leaves an open event at once, since joining again undoes it", async () => {
    await show(hikingEvent({ myStatus: "Joined" }));
    await screen.findByText("Lämna");

    await user.press(screen.getByText("Lämna"));
    await waitFor(() => expect(mockLeave).toHaveBeenCalled());

    expect(screen.queryByTestId("event-leave-dialog")).not.toBeOnTheScreen();
    expect(mockLeave).toHaveBeenCalledWith("e1");
  });

  it("asks before leaving a private event, and stays when the answer is no", async () => {
    await show(hikingEvent({ visibility: "Private", myStatus: "Joined" }));
    await screen.findByText("Lämna");

    await user.press(screen.getByText("Lämna"));

    expect(screen.getByTestId("event-leave-dialog")).toBeOnTheScreen();
    expect(screen.getByText(/behöver en ny inbjudan/)).toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "Avbryt" }));
    expect(mockLeave).not.toHaveBeenCalled();

    await user.press(defined(screen.getAllByText("Lämna")[0], "Lämna"));
    await user.press(within(screen.getByTestId("event-leave-dialog")).getByRole("button", { name: "Lämna" }));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());

    expect(mockLeave).toHaveBeenCalledWith("e1");
    expect(mockBack).toHaveBeenCalledTimes(1);
  });

  it("stays on an open event after leaving it", async () => {
    await show(hikingEvent({ myStatus: "Joined" }));
    await screen.findByText("Lämna");

    await user.press(screen.getByText("Lämna"));
    await waitFor(() => expect(mockLeave).toHaveBeenCalled());
    await settle();

    expect(mockBack).not.toHaveBeenCalled();
  });

  it("shows the unread count on the board link once joined", async () => {
    await show(
      hikingEvent({
        myStatus: "Joined",
        unreadPostCount: 3,
        permissions: { ...NO_PERMISSIONS, canReadBoard: true },
      }),
    );
    await screen.findByTestId("event-board-link");

    const badge = screen.getByTestId("event-board-link-badge");
    expect(badge).toHaveTextContent("3");
    expect(badge.props.accessibilityLabel).toBe("3 nya inlägg");
  });

  it("shows no unread badge when everything is read", async () => {
    await show(
      hikingEvent({ myStatus: "Joined", unreadPostCount: 0, permissions: { ...NO_PERMISSIONS, canReadBoard: true } }),
    );
    await screen.findByTestId("event-board-link");

    expect(screen.queryByTestId("event-board-link-badge")).not.toBeOnTheScreen();
  });

  it("labels the trail row as a link to the trail", async () => {
    await show(hikingEvent());
    await screen.findByTestId("event-trail-link");

    expect(screen.getByTestId("event-trail-link")).toHaveTextContent(/Visa leden/);
  });

  it("shows the past banner on an event that has taken place", async () => {
    await show(hikingEvent({ isPast: true }));
    await screen.findByTestId("event-top-bar");
    expect(screen.getByTestId("event-past-banner")).toHaveTextContent("Evenemanget är avslutat.");
  });

  it("offers no Leave on an event that has ended, so the action bar goes", async () => {
    await show(hikingEvent({ isPast: true, myStatus: "Joined" }));
    await screen.findByTestId("event-past-banner");

    expect(screen.queryByText("Lämna")).not.toBeOnTheScreen();
    expect(screen.queryByTestId("event-action-bar")).not.toBeOnTheScreen();
  });

  it("leaves a past cancelled event to its cancelled banner", async () => {
    await show(hikingEvent({ isPast: true, status: "Cancelled" }));
    await screen.findByTestId("event-cancelled-banner");
    expect(screen.queryByTestId("event-past-banner")).not.toBeOnTheScreen();
  });

  it("shows no past banner on an upcoming event", async () => {
    await show(hikingEvent());
    await screen.findByTestId("event-top-bar");
    expect(screen.queryByTestId("event-past-banner")).not.toBeOnTheScreen();
  });

  it("shows the cancelled banner and no join", async () => {
    await show(hikingEvent({ status: "Cancelled" }));
    await screen.findByTestId("event-cancelled-banner");

    expect(screen.queryByText("Gå med")).not.toBeOnTheScreen();
  });

  it("locks the board for someone who has not joined", async () => {
    await show(hikingEvent());
    await screen.findByTestId("event-board-link");

    expect(screen.getByText("Gå med för att läsa och skriva")).toBeOnTheScreen();
    await user.press(screen.getByText("Anslagstavlan"));
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("draws the linked trail on the map and opens the trail's follow view from it", async () => {
    await show(hikingEvent());
    await screen.findByTestId("route-preview");

    expect(mockTrailCoordinates).toHaveBeenCalledWith("t1");
    await user.press(screen.getByLabelText("Visa kartvy"));
    expect(mockNavigate).toHaveBeenCalledWith({
      pathname: "/(tabs)/events/follow/[identifier]",
      params: { identifier: "t1" },
    });
  });

  it("opens an own route in the event's own follow view", async () => {
    const coordinates = JSON.stringify([
      { latitude: 57.72, longitude: 12.94 },
      { latitude: 57.73, longitude: 12.95 },
    ]);
    await show(
      hikingEvent({ trailIdentifier: null, trailName: null, route: { kind: "Own", lengthMeters: 1200, coordinates } }),
    );
    await screen.findByTestId("route-preview");

    await user.press(screen.getByLabelText("Visa kartvy"));
    expect(mockTrailCoordinates).not.toHaveBeenCalled();
    expect(mockNavigate).toHaveBeenCalledWith({
      pathname: "/(tabs)/events/route/[identifier]",
      params: { identifier: "e1" },
    });
  });

  it("shows a meeting point alone on a map that opens nothing", async () => {
    await show(
      hikingEvent({
        trailIdentifier: null,
        trailName: null,
        meetingPointLongitude: 12.94,
        meetingPointLatitude: 57.72,
        meetingPointName: "Parkeringen",
      }),
    );
    expect(await screen.findByTestId("route-preview")).toBeOnTheScreen();
    expect(screen.queryByLabelText("Visa kartvy")).not.toBeOnTheScreen();
  });

  it("offers sharing for an open event only", async () => {
    await show(hikingEvent());
    await screen.findByTestId("event-board-link");
    expect(screen.getByTestId("event-share")).toBeOnTheScreen();

    await show(hikingEvent({ visibility: "Private" }));
    await screen.findByTestId("event-board-link");
    expect(screen.queryByTestId("event-share")).not.toBeOnTheScreen();
  });

  it("opens the edit form in the same stack from the manage menu", async () => {
    await show(hikingEvent({ myRole: "CoHost", permissions: { ...NO_PERMISSIONS, canEdit: true } }));
    await screen.findByTestId("event-manage-menu");

    await user.press(screen.getByRole("button", { name: "Fler val" }));
    await screen.findByText("Redigera");
    await user.press(screen.getByText("Redigera"));

    expect(mockNavigate).toHaveBeenCalledWith({
      pathname: "/(tabs)/events/edit/[identifier]",
      params: { identifier: "e1" },
    });
  });

  it("lists participants once joined, and lets a host remove one after confirming", async () => {
    await show(
      hikingEvent({
        myRole: "Organizer",
        myStatus: "Joined",
        permissions: { ...NO_PERMISSIONS, canRemoveParticipants: true, canReadBoard: true },
      }),
      {
        participantCount: 2,
        interestedCount: 0,
        participants: [
          { userIdentifier: "me", nickName: "jag", role: "Organizer", joinedAt: "2026-10-01T10:00:00Z" },
          { userIdentifier: "u2", nickName: "bertil", role: "Participant", joinedAt: "2026-10-02T10:00:00Z" },
        ],
        invited: [],
      },
    );
    await screen.findByTestId("event-participant-bertil");

    expect(screen.queryByTestId("event-participant-menu-jag")).not.toBeOnTheScreen();
    await user.press(screen.getByRole("button", { name: "Val för bertil" }));
    await screen.findByText("Ta bort från evenemanget");
    await user.press(screen.getByText("Ta bort från evenemanget"));
    await screen.findByTestId("event-remove-participant-dialog");
    expect(mockRemove).not.toHaveBeenCalled();

    await user.press(screen.getByRole("button", { name: "Ta bort från evenemanget" }));
    await waitFor(() => expect(mockRemove).toHaveBeenCalled());
    expect(mockRemove).toHaveBeenCalledWith("e1", "u2");
  });
});
