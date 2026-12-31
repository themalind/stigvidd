// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { eventSummary } from "@/test/fixtures/event";
import { acceptEventInvitation, getEventInvitations, getEvents, getMyEvents } from "@/api/events";
import { loginReturnPathAtom, userAtom } from "@/atoms/auth-atoms";
import EventsListScreen from "@/components/event/events-list-screen";
import { EventSummary } from "@/data/types";
import { drainTimers } from "@/test/flush";
import { trackAppState } from "@/test/app-state";
import { renderWithProviders } from "@/test/render";
import { FAR_DOWN, scrollTo } from "@/test/scroll";
import { BORDER_RADIUS } from "@/constants/constants";
import { act, fireEvent, screen, userEvent, waitFor } from "@testing-library/react-native";

const user = userEvent.setup();

// Explicit, so the component and requireMock share one instance of the root manual mock. keep-comment: why the explicit mock
jest.mock("react-native-paper-dates");
const { mockPickers } = jest.requireMock<{
  mockPickers: {
    date: { onConfirm: (range: { startDate?: Date; endDate?: Date }) => void; validRange?: { startDate: Date } } | null;
  };
}>("react-native-paper-dates");

const mockGetEvents = jest.mocked(getEvents);
const mockGetMine = jest.mocked(getMyEvents);
const mockGetInvitations = jest.mocked(getEventInvitations);
const mockAccept = jest.mocked(acceptEventInvitation);
const mockNavigate = jest.fn();

jest.mock("@/api/events");

const mockOpenTabStart = jest.fn();
jest.mock("@/hooks/useOpenTabStart", () => ({ useOpenTabStart: () => mockOpenTabStart }));

jest.mock("expo-router", () => ({
  router: { navigate: (...args: unknown[]) => mockNavigate(...args), back: jest.fn(), canGoBack: () => true },
  usePathname: () => "/events",
}));

jest.mock("@/utils/navigation", () => ({ guardedNavigate: (fn: () => void) => fn() }));

// The pause before a search is sent has its own test; here the text goes out at once. keep-comment: why the debounce is identity
jest.mock("@/hooks/useDebouncedValue", () => ({ useDebouncedValue: <T,>(value: T) => value }));

let mockLocation: { latitude: number; longitude: number } | null = null;
jest.mock("@/hooks/location/useUserLocation", () => ({ useRealUserLocation: () => mockLocation }));

let mockSignedIn = true;
jest.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ isAuthenticated: mockSignedIn, logout: jest.fn() }),
}));

function summary(identifier: string, title: string, overrides: Partial<EventSummary> = {}) {
  return eventSummary({ identifier, title, ...overrides });
}

async function show() {
  await renderWithProviders(<EventsListScreen />, {
    initialAtoms: [[userAtom, { id: "u1", email: "a@b.se", username: "jag" }]],
  });
  await screen.findByText("Fikapromenad");
}

async function showMine() {
  await show();
  await user.press(screen.getByRole("tab", { name: /^Mina/ }));
  await screen.findByTestId("event-invitations");
}

async function showSignedOut() {
  mockSignedIn = false;
  const rendered = await renderWithProviders(<EventsListScreen />);
  await screen.findByText("Fikapromenad");
  return rendered;
}

beforeEach(() => {
  mockSignedIn = true;
  mockLocation = null;
  mockGetInvitations.mockResolvedValue([
    {
      event: summary("inv", "Hemlig tur", { visibility: "Private" }),
      invitedByNickName: "maja",
      invitedAt: "2026-11-01T10:00:00Z",
    },
  ]);
  mockGetMine.mockResolvedValue({ items: [summary("mine", "Min tur", { myRole: "Organizer" })], nextCursor: null });
  mockGetEvents.mockResolvedValue({ items: [summary("open", "Fikapromenad")], nextCursor: null });
  mockAccept.mockResolvedValue(undefined);
});

describe("EventsListScreen", () => {
  it("starts on Utforska with the open feed, which the server sends without events one is already in", async () => {
    await show();

    expect(mockGetEvents).toHaveBeenCalledWith(expect.objectContaining({ excludeMine: true }));
    expect(screen.getByTestId("events-tabs-explore")).toBeSelected();
    expect(screen.getByText("Fikapromenad")).toBeOnTheScreen();
    expect(screen.queryByText("Min tur")).not.toBeOnTheScreen();
    expect(screen.queryByTestId("event-invitations")).not.toBeOnTheScreen();
  });

  it("starts the next tab at the top, without the last tab's back-to-top button", async () => {
    await show();
    await scrollTo("events-list", FAR_DOWN);
    expect(screen.getByTestId("back-to-top")).toBeOnTheScreen();

    await user.press(screen.getByTestId("events-tabs-mine"));

    expect(screen.queryByTestId("back-to-top")).not.toBeOnTheScreen();
  });

  it("counts the invitations on the Mina tab", async () => {
    await show();
    await screen.findByTestId("events-tabs-mine-badge");

    expect(screen.getByTestId("events-tabs-mine-badge")).toHaveTextContent("1");
  });

  it("lists invitations above one's own events under Mina", async () => {
    await showMine();

    expect(screen.getByText(/Hemlig tur/)).toBeOnTheScreen();
    expect(screen.getByText("Dina kommande")).toBeOnTheScreen();
    expect(screen.getByText("Min tur")).toBeOnTheScreen();
    expect(screen.queryByText("Fikapromenad")).not.toBeOnTheScreen();
  });

  it("pages one's own events when the Mina list reaches its end", async () => {
    mockGetMine.mockImplementation(({ past, cursor } = {}) => {
      if (past) return Promise.resolve({ items: [], nextCursor: null });
      return Promise.resolve(
        cursor
          ? { items: [summary("mine2", "Andra egna")], nextCursor: null }
          : { items: [summary("mine", "Min tur", { myRole: "Organizer" })], nextCursor: "c1" },
      );
    });
    await showMine();
    await screen.findByText("Min tur");

    await fireEvent(screen.getByTestId("events-list"), "endReached");
    expect(await screen.findByText("Andra egna")).toBeOnTheScreen();
    expect(screen.getByText("Min tur")).toBeOnTheScreen();
    expect(mockGetMine).toHaveBeenCalledWith(expect.objectContaining({ past: false, cursor: "c1" }));
  });

  it("sets every invitation on its own plate", async () => {
    mockGetInvitations.mockResolvedValue([
      { event: summary("inv", "Hemlig tur"), invitedByNickName: "maja", invitedAt: "2026-11-01T10:00:00Z" },
      { event: summary("inv2", "Andra turen"), invitedByNickName: "olle", invitedAt: "2026-11-01T11:00:00Z" },
    ]);
    await showMine();
    await screen.findByTestId("event-invitation-inv2");

    for (const id of ["event-invitation-inv", "event-invitation-inv2"]) {
      expect(screen.getByTestId(id)).toHaveStyle({ padding: 12, borderRadius: BORDER_RADIUS });
    }
  });

  it("puts the event's name and the inviter in bold", async () => {
    await showMine();
    await screen.findByTestId("event-invitation-inviter");

    expect(screen.getByTestId("event-invitation-title")).toHaveTextContent("Hemlig tur");
    expect(screen.getByTestId("event-invitation-title")).toHaveStyle({ fontFamily: "Inter_600SemiBold" });
    expect(screen.getByTestId("event-invitation-inviter")).toHaveTextContent("maja");
    expect(screen.getByTestId("event-invitation-inviter")).toHaveStyle({ fontFamily: "Inter_600SemiBold" });
    expect(screen.getByText(/Inbjuden av/)).toBeOnTheScreen();
  });

  it("opens a feed event in the events tab", async () => {
    await show();

    await user.press(screen.getByText("Fikapromenad"));

    expect(mockNavigate).toHaveBeenCalledWith({
      pathname: "/(tabs)/events/event/[identifier]",
      params: { identifier: "open" },
    });
  });

  it("opens the create form", async () => {
    await show();

    await user.press(screen.getByRole("button", { name: "Skapa" }));

    expect(mockNavigate).toHaveBeenCalledWith("/(tabs)/events/create");
  });

  it("accepts an invitation inline", async () => {
    await showMine();

    await user.press(screen.getByText("Tacka ja"));
    await waitFor(() => expect(mockAccept).toHaveBeenCalled());

    expect(mockAccept).toHaveBeenCalledWith("inv");
  });

  it("loads past events before the Tidigare tab is opened, and pages them at the list's end", async () => {
    mockGetMine.mockImplementation(({ past, cursor } = {}) => {
      if (!past) return Promise.resolve({ items: [], nextCursor: null });
      return Promise.resolve(
        cursor
          ? { items: [summary("old2", "Svampturen")], nextCursor: null }
          : { items: [summary("old1", "Höstpromenaden")], nextCursor: "c1" },
      );
    });
    await show();
    expect(mockGetMine).toHaveBeenCalledWith(expect.objectContaining({ past: true }));

    await user.press(screen.getByRole("tab", { name: "Tidigare" }));
    expect(screen.getByTestId("events-search")).toBeOnTheScreen();
    await screen.findByText("Höstpromenaden");

    expect(screen.queryByText("Fikapromenad")).not.toBeOnTheScreen();
    expect(screen.getAllByTestId("event-past-tag")).toHaveLength(1);
    expect(screen.getByTestId("event-card-old1")).toHaveTextContent(/Avslutat/);

    await fireEvent(screen.getByTestId("events-list"), "endReached");
    expect(await screen.findByText("Svampturen")).toBeOnTheScreen();
    expect(screen.getByText("Höstpromenaden")).toBeOnTheScreen();
  });

  it("says so when there are no past events", async () => {
    mockGetMine.mockResolvedValue({ items: [], nextCursor: null });
    await show();

    await user.press(screen.getByRole("tab", { name: "Tidigare" }));
    expect(await screen.findByText("Inga tidigare evenemang än")).toBeOnTheScreen();
    expect(screen.queryByTestId("events-empty-mine")).not.toBeOnTheScreen();
    expect(screen.queryByTestId("events-search")).not.toBeOnTheScreen();

    await user.press(screen.getByRole("button", { name: "Utforska evenemang" }));
    expect(screen.getByRole("tab", { name: "Utforska" })).toBeSelected();
  });

  describe("empty lists", () => {
    beforeEach(() => {
      mockGetEvents.mockResolvedValue({ items: [], nextCursor: null });
      mockGetMine.mockResolvedValue({ items: [], nextCursor: null });
      mockGetInvitations.mockResolvedValue([]);
    });

    async function showEmpty() {
      await renderWithProviders(<EventsListScreen />, {
        initialAtoms: [[userAtom, { id: "u1", email: "a@b.se", username: "jag" }]],
      });
      await screen.findByTestId("events-empty-explore");
    }

    it("invites to create the first event when Utforska is empty", async () => {
      await showEmpty();

      expect(screen.getByText("Här samlas evenemangen")).toBeOnTheScreen();
      await user.press(screen.getByRole("button", { name: "Skapa evenemang" }));

      expect(mockNavigate).toHaveBeenCalledWith("/(tabs)/events/create");
    });

    it("asks a signed-out visitor to log in from the empty card", async () => {
      mockSignedIn = false;
      await renderWithProviders(<EventsListScreen />);
      await screen.findByTestId("events-empty-explore");

      await user.press(screen.getByRole("button", { name: "Skapa evenemang" }));

      expect(screen.getByTestId("not-authenticated-dialog")).toBeOnTheScreen();
      expect(mockNavigate).not.toHaveBeenCalledWith("/(tabs)/events/create");
    });

    it("sends an empty Mina back to Utforska", async () => {
      await showEmpty();
      await user.press(screen.getByRole("tab", { name: "Mina" }));
      await screen.findByTestId("events-empty-mine");

      await user.press(screen.getByRole("button", { name: "Utforska" }));

      expect(screen.getByTestId("events-tabs-explore")).toBeSelected();
      expect(screen.getByTestId("events-empty-explore")).toBeOnTheScreen();
    });

    it("hides the search and quick filters behind the card", async () => {
      await showEmpty();

      expect(screen.queryByTestId("events-search")).not.toBeOnTheScreen();
      expect(screen.queryByTestId("events-chip-weekend")).not.toBeOnTheScreen();
    });

    it("shows the search on the tab that has events while another tab is empty", async () => {
      mockGetMine.mockResolvedValue({ items: [summary("mine", "Min tur")], nextCursor: null });
      await showEmpty();

      await user.press(screen.getByRole("tab", { name: "Mina" }));
      await screen.findByText("Min tur");

      expect(screen.getByTestId("events-search")).toBeOnTheScreen();
    });

    it("keeps the search and the no-matches text when a search finds nothing", async () => {
      mockGetEvents.mockImplementation(({ search } = {}) =>
        Promise.resolve({ items: search ? [] : [summary("open", "Fikapromenad")], nextCursor: null }),
      );
      await show();

      await user.type(screen.getByLabelText("Sök evenemang, plats, led eller arrangör"), "kype");
      expect(await screen.findByTestId("events-no-matches")).toBeOnTheScreen();
      expect(screen.getByTestId("events-search")).toBeOnTheScreen();
      expect(screen.queryByTestId("events-empty-explore")).not.toBeOnTheScreen();
    });
  });

  describe("signed out", () => {
    it("lists the open feed without asking for invitations, own events or past events", async () => {
      mockGetEvents.mockResolvedValue({ items: [summary("open", "Fikapromenad")], nextCursor: null });

      await showSignedOut();

      expect(screen.getByText("Fikapromenad")).toBeOnTheScreen();
      expect(screen.queryByTestId("sign-in-prompt")).not.toBeOnTheScreen();
      expect(screen.queryByTestId("events-tabs")).not.toBeOnTheScreen();
      expect(mockGetInvitations).not.toHaveBeenCalled();
      expect(mockGetMine).not.toHaveBeenCalled();
    });

    it("asks for a login instead of opening the create form, and returns here after it", async () => {
      const { store } = await showSignedOut();

      await user.press(screen.getByRole("button", { name: "Skapa" }));
      expect(screen.getByTestId("not-authenticated-dialog")).toBeOnTheScreen();
      expect(mockNavigate).not.toHaveBeenCalledWith("/(tabs)/events/create");

      await user.press(screen.getByText("Logga in"));

      expect(mockOpenTabStart).toHaveBeenCalledWith("/(tabs)/(profile-stack)/login");
      expect(store.get(loginReturnPathAtom)).toBe("/events");
    });
  });

  describe("search and filters", () => {
    const lastFeedQuery = () => mockGetEvents.mock.lastCall?.[0];

    async function settleOn(check: () => boolean) {
      await drainTimers();
      expect(check()).toBe(true);
    }

    it("sends the typed text to the server, trimmed", async () => {
      await show();

      await user.type(screen.getByLabelText("Sök evenemang, plats, led eller arrangör"), "  kype ");

      await settleOn(() => lastFeedQuery()?.search === "kype");
      expect(lastFeedQuery()).toEqual(expect.objectContaining({ excludeMine: true, search: "kype" }));
    });

    it("sends a weekend window from the quick filter and counts it on the filter button", async () => {
      await show();

      await user.press(screen.getByRole("button", { name: "I helgen" }));

      await settleOn(() => lastFeedQuery()?.from !== undefined);
      const { from = "", to = "" } = lastFeedQuery() ?? {};
      expect(new Date(to).getTime() - new Date(from).getTime()).toBeGreaterThanOrEqual(23 * 3600 * 1000);
      expect(new Date(from).getDay()).toBe(new Date().getDay() === 0 ? 0 : 6);
      expect(screen.getByTestId("events-filter-button-count")).toHaveTextContent("1");
      expect(screen.getByTestId("events-chip-weekend")).toBeSelected();
    });

    it("offers near me only with a position, and then sorts by distance", async () => {
      await show();
      expect(screen.queryByTestId("events-chip-near-me")).not.toBeOnTheScreen();

      await screen.unmount();
      mockLocation = { latitude: 57.72106, longitude: 12.93987 };
      await show();
      await user.press(screen.getByRole("button", { name: "Nära mig" }));

      await settleOn(() => lastFeedQuery()?.sort === "Distance");
      expect(lastFeedQuery()).toEqual(
        expect.objectContaining({ lat: 57.721, lon: 12.94, radiusKm: 25, sort: "Distance" }),
      );
    });

    it("says nothing matches, and clearing brings the plain feed back", async () => {
      mockGetEvents.mockImplementation(({ search } = {}) =>
        Promise.resolve({ items: search ? [] : [summary("open", "Fikapromenad")], nextCursor: null }),
      );
      await show();

      await user.type(screen.getByLabelText("Sök evenemang, plats, led eller arrangör"), "kajak");
      await settleOn(() => screen.queryByTestId("events-no-matches") !== null);
      expect(screen.getByText("Inga evenemang matchar")).toBeOnTheScreen();

      await user.press(screen.getByRole("button", { name: "Rensa filter" }));
      await settleOn(() => screen.queryByText("Fikapromenad") !== null);
      expect(lastFeedQuery()?.search).toBeUndefined();
      expect(screen.queryByTestId("events-clear-filters")).not.toBeOnTheScreen();
    });

    it("searches past events too, without the date filters", async () => {
      mockGetMine.mockImplementation(({ past } = {}) =>
        Promise.resolve({ items: past ? [summary("old", "Gammal tur")] : [], nextCursor: null }),
      );
      await show();
      await user.press(screen.getByRole("tab", { name: "Tidigare" }));
      await settleOn(() => screen.queryByText("Gammal tur") !== null);

      expect(screen.queryByTestId("events-chip-today")).not.toBeOnTheScreen();
      await user.type(screen.getByLabelText("Sök evenemang, plats, led eller arrangör"), "gammal");

      await settleOn(() => mockGetMine.mock.lastCall?.[0]?.search === "gammal");
      expect(mockGetMine.mock.lastCall?.[0]).toEqual(expect.objectContaining({ past: true, search: "gammal" }));
      expect(mockGetMine.mock.lastCall?.[0]?.from).toBeUndefined();
    });

    it("does not count a date choice on the past tab, where it does not apply", async () => {
      await show();
      await user.press(screen.getByRole("button", { name: "I helgen" }));
      await settleOn(() => screen.queryByTestId("events-filter-button-count") !== null);

      await user.press(screen.getByRole("tab", { name: "Tidigare" }));
      await settleOn(() => screen.queryByTestId("event-past-tag") !== null);

      expect(screen.queryByTestId("events-filter-button-count")).not.toBeOnTheScreen();
      expect(screen.queryByTestId("events-clear-filters")).not.toBeOnTheScreen();
      expect(screen.queryByTestId("events-no-matches")).not.toBeOnTheScreen();
    });

    it("clears the filters from the sheet but keeps the typed text", async () => {
      await show();
      await user.press(screen.getByRole("button", { name: "Platser kvar" }));
      await settleOn(() => lastFeedQuery()?.onlyWithSpots === true);
      await user.type(screen.getByLabelText("Sök evenemang, plats, led eller arrangör"), "kype");
      await settleOn(() => lastFeedQuery()?.search === "kype");

      await user.press(screen.getByRole("button", { name: "Filter" }));
      await user.press(screen.getByRole("button", { name: "Rensa" }));

      await settleOn(() => lastFeedQuery()?.onlyWithSpots === undefined);
      expect(lastFeedQuery()?.search).toBe("kype");
      expect(screen.getByTestId("events-search")).toHaveProp("value", "kype");
    });

    it("applies the length, route and spots choices from the filter sheet", async () => {
      await show();
      await user.press(screen.getByRole("button", { name: "Filter" }));

      await user.press(screen.getByRole("button", { name: "5–15 km, Längd på rutten" }));
      await user.press(screen.getByRole("button", { name: "Egen rutt, Rutt" }));
      await fireEvent(screen.getByTestId("event-filter-spots"), "valueChange", true);

      await settleOn(() => lastFeedQuery()?.onlyWithSpots === true);
      expect(lastFeedQuery()).toEqual(
        expect.objectContaining({ minLengthKm: 5, maxLengthKm: 15, routeKind: "Own", onlyWithSpots: true }),
      );
      expect(screen.getByTestId("events-filter-button-count")).toHaveTextContent("3");
    });

    it("tells a screen reader which filter each 'all' belongs to", async () => {
      await show();
      await user.press(screen.getByRole("button", { name: "Filter" }));

      for (const name of ["Alla, När", "Alla, Längd på rutten", "Alla, Rutt"]) {
        expect(screen.getByRole("button", { name })).toBeOnTheScreen();
      }
    });

    it("no longer offers yesterday in the date range once the app comes back the day after", async () => {
      jest.useFakeTimers({ now: new Date(2026, 11, 28, 20) });
      const comeBack = trackAppState();
      await show();

      jest.setSystemTime(new Date(2026, 11, 29, 8));
      await comeBack();
      await user.press(screen.getByRole("button", { name: "Filter" }));
      await user.press(screen.getByRole("button", { name: "Välj datum…, När" }));

      expect(mockPickers.date?.validRange?.startDate).toEqual(new Date(2026, 11, 29));
    });

    it("sends a picked date range with its last day included", async () => {
      await show();
      await user.press(screen.getByRole("button", { name: "Filter" }));
      await user.press(screen.getByRole("button", { name: "Välj datum…, När" }));

      const picker = mockPickers.date;
      if (!picker) throw new Error("expected the range picker to open");
      await act(async () => {
        picker.onConfirm({ startDate: new Date(2030, 4, 10, 12), endDate: new Date(2030, 4, 12) });
      });

      await settleOn(() => lastFeedQuery()?.from !== undefined);
      expect(lastFeedQuery()).toEqual(
        expect.objectContaining({
          from: new Date(2030, 4, 10).toISOString(),
          to: new Date(2030, 4, 13).toISOString(),
        }),
      );
      expect(screen.getByText(/10 maj – 12 maj/)).toBeOnTheScreen();
    });
  });
});
