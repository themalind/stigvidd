// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { sharedHike } from "@/test/fixtures/hike";
import { getIncomingSharedHike, getSharedHikes } from "@/api/shared-hikes";
import { setPlatform } from "@/test/platform";
import { drainTimers } from "@/test/flush";
import { stubMeasureInWindow } from "@/test/measure";
import { defined } from "@/test/defined";
import { renderWithProviders } from "@/test/render";
import { act, screen, userEvent } from "@testing-library/react-native";
import SharedHikesScreen from "@/app/(tabs)/(profile-stack)/user/shared-hikes";

const user = userEvent.setup();

const mockGetSharedHikes = jest.mocked(getSharedHikes);
const mockGetIncoming = jest.mocked(getIncomingSharedHike);
const mockAccept = jest.fn();
const mockReject = jest.fn();
const mockRefetchIncoming = jest.fn();
const mockNavigate = jest.fn();
let mockIncoming: { data?: unknown[]; isPending: boolean; isError: boolean };
let mockMutationsPending = false;

jest.mock("@/api/shared-hikes");

jest.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ isAuthenticated: true }) }));

jest.mock("@/atoms/user-atoms", () => {
  const { atom } = jest.requireActual("jotai");
  return { stigviddUserAtom: atom({ data: { identifier: "me", nickName: "jag" } }) };
});

// The real atom is a query atom that would fetch; the screen only reads its result shape.
jest.mock("@/atoms/friends-atoms", () => {
  const { atom } = jest.requireActual("jotai");
  return {
    incomingSharedHikesAtom: atom(() => ({
      ...mockIncoming,
      refetch: mockRefetchIncoming,
    })),
  };
});

jest.mock("@/hooks/shared-hikes/useSharedHikeMutations", () => ({
  useSharedHikeMutations: () => ({
    acceptMutation: { mutate: mockAccept, isPending: mockMutationsPending },
    rejectMutation: { mutate: mockReject, isPending: mockMutationsPending },
  }),
}));

jest.mock("expo-router", () => ({
  useRouter: () => ({ navigate: mockNavigate, back: jest.fn() }),
  router: { navigate: (...args: unknown[]) => mockNavigate(...args), back: jest.fn() },
}));

function incoming(count: number) {
  return Array.from({ length: count }, (_, i) =>
    sharedHike({ hikeIdentifier: `in-${i}`, hikeName: `Förfrågan ${i}`, sharedByName: `vän-${i}` }),
  );
}

async function show() {
  const rendered = await renderWithProviders(<SharedHikesScreen />);
  await screen.findByText("Delade promenader");
  return rendered;
}

beforeEach(async () => {
  await stubMeasureInWindow();
  setPlatform("android");
  mockMutationsPending = false;
  mockIncoming = { data: [], isPending: false, isError: false };
  mockGetSharedHikes.mockResolvedValue([sharedHike()]);
  mockGetIncoming.mockResolvedValue(sharedHike({ hikeIdentifier: "in-0", hikeName: "Förfrågan 0" }));
});

it("waits for both lists before drawing the page", async () => {
  mockIncoming = { data: undefined, isPending: true, isError: false };
  await renderWithProviders(<SharedHikesScreen />);

  expect(screen.queryByText("Delade promenader")).not.toBeOnTheScreen();
});

it("lists a received walk with who sent it and when", async () => {
  await show();

  expect(screen.getByText("Mottagna promenader")).toBeOnTheScreen();
  expect(screen.getByText("Kvällspromenad")).toBeOnTheScreen();
  expect(screen.getByText("Delad av: bertil")).toBeOnTheScreen();
  expect(screen.getByText("2026-05-04")).toBeOnTheScreen();
});

it("names a sharer who deleted their account as a deleted user, in both lists", async () => {
  mockGetSharedHikes.mockResolvedValue([sharedHike({ sharedByName: null, sharedByIdentifier: null })]);
  mockIncoming = {
    data: [sharedHike({ hikeIdentifier: "in-0", sharedByName: null, sharedByIdentifier: null })],
    isPending: false,
    isError: false,
  };
  await show();

  expect(screen.getAllByText("Delad av: Borttagen användare")).toHaveLength(2);
  expect(screen.queryByText("Delad av: ")).not.toBeOnTheScreen();
});

it("says the shelf is empty rather than showing an empty card", async () => {
  mockGetSharedHikes.mockResolvedValue([]);
  await show();

  expect(screen.getByText("Promenader från dina vänner")).toBeOnTheScreen();
  expect(screen.queryByText("Mottagna promenader")).not.toBeOnTheScreen();
});

it("hides the search and filter controls while nothing is received", async () => {
  mockGetSharedHikes.mockResolvedValue([]);
  await show();

  expect(screen.queryByTestId("icon-search")).not.toBeOnTheScreen();
  expect(screen.queryByTestId("icon-filter-list")).not.toBeOnTheScreen();
});

// Two different empty states again: nothing received, and a search that matched nothing.
it("tells an empty shelf apart from a search that matched nothing", async () => {
  await show();

  await user.press(screen.getByRole("button", { name: "Sök" }));
  await user.type(screen.getByPlaceholderText("Sök bland promenader..."), "finns inte");

  expect(screen.getByText("Inga promenader hittades")).toBeOnTheScreen();
  expect(screen.queryByText("Promenader från dina vänner")).not.toBeOnTheScreen();
});

it("keeps the invitations out of the way until there are some", async () => {
  const { unmount } = await show();
  expect(screen.queryByText(/Inkommande/)).not.toBeOnTheScreen();
  await unmount();

  mockIncoming = { data: incoming(2), isPending: false, isError: false };
  await show();

  expect(screen.getByText("Inkommande (2)")).toBeOnTheScreen();
  expect(screen.getByText("Förfrågan 0")).toBeOnTheScreen();
  expect(screen.getByText("Delad av: vän-1")).toBeOnTheScreen();
});

// The invitation list is a preview: five rows, then a button for the rest.
it("caps the invitation preview and expands on request", async () => {
  mockIncoming = { data: incoming(7), isPending: false, isError: false };
  await show();

  expect(screen.getByText("Förfrågan 4")).toBeOnTheScreen();
  expect(screen.queryByText("Förfrågan 5")).not.toBeOnTheScreen();

  await user.press(screen.getByText("Visa alla (7)"));
  expect(screen.getByText("Förfrågan 6")).toBeOnTheScreen();

  await user.press(screen.getByText("Visa färre"));
  expect(screen.queryByText("Förfrågan 5")).not.toBeOnTheScreen();
});

it("accepts and rejects the invitation the button belongs to", async () => {
  mockIncoming = { data: incoming(2), isPending: false, isError: false };
  await show();

  await user.press(defined(screen.getAllByLabelText("Acceptera")[1], "second Acceptera"));
  expect(mockAccept).toHaveBeenCalledWith("in-1");

  await user.press(defined(screen.getAllByLabelText("Avvisa")[0], "Avvisa"));
  expect(mockReject).toHaveBeenCalledWith("in-0");
});

// Both buttons on every row go dead while either mutation is in flight.
it("takes no second answer while one is in flight", async () => {
  mockIncoming = { data: incoming(2), isPending: false, isError: false };
  mockMutationsPending = true;
  await show();

  await user.press(defined(screen.getAllByLabelText("Acceptera")[0], "Acceptera"));
  await user.press(defined(screen.getAllByLabelText("Avvisa")[0], "Avvisa"));

  expect(mockAccept).not.toHaveBeenCalled();
  expect(mockReject).not.toHaveBeenCalled();
});

// The row opens the walk before the decision, and offers the same decision there.
it("opens an invitation for inspection, and answers from inside it", async () => {
  mockIncoming = { data: incoming(2), isPending: false, isError: false };
  await show();

  await user.press(screen.getByText("Förfrågan 1"));
  expect(await screen.findByText("Acceptera")).toBeOnTheScreen();
  expect(mockGetIncoming).toHaveBeenCalledWith("in-1");

  await user.press(screen.getByText("Acceptera"));
  expect(mockAccept).toHaveBeenCalledWith("in-1");
  expect(screen.queryByText("Avvisa")).not.toBeOnTheScreen();
});

it("opens a received walk as its own screen, without asking for a decision", async () => {
  await show();

  await user.press(screen.getByText("Kvällspromenad"));

  expect(mockNavigate).toHaveBeenCalledWith({
    pathname: "/(tabs)/(profile-stack)/shared-hike/[identifier]",
    params: { identifier: "hike-1" },
  });
  expect(screen.queryByText("Acceptera")).not.toBeOnTheScreen();
});

it("loads the shared walks again when the user retries after a failure", async () => {
  mockGetSharedHikes.mockRejectedValueOnce(new Error("nätverket"));
  await renderWithProviders(<SharedHikesScreen />);
  await screen.findByText("Försök igen");

  await user.press(screen.getByText("Försök igen"));
  await screen.findByText("Kvällspromenad");

  expect(mockGetSharedHikes).toHaveBeenCalledTimes(2);
});

it("keeps the way back on the error screen on iOS, the platform that draws one", async () => {
  setPlatform("ios");
  mockGetSharedHikes.mockRejectedValueOnce(new Error("nätverket"));
  await renderWithProviders(<SharedHikesScreen />);
  await screen.findByText("Försök igen");

  expect(screen.getByTestId("back-button")).toBeOnTheScreen();
  setPlatform("android");
});

it("offers a retry when the invitations could not be fetched", async () => {
  mockIncoming = { data: undefined, isPending: false, isError: true };
  await show();

  expect(screen.getByText("Kunde inte hämta förfrågningar")).toBeOnTheScreen();
  await user.press(screen.getByText("Försök igen"));

  expect(mockRefetchIncoming).toHaveBeenCalledTimes(1);
});

it("keeps the shared walks on screen when a later refetch fails", async () => {
  const { queryClient } = await show();
  await screen.findByText("Kvällspromenad");
  mockGetSharedHikes.mockRejectedValue(new TypeError("Network request failed"));
  await act(async () => {
    await queryClient.refetchQueries();
  });
  // Gives an error screen every tick it would need to replace the content. keep-comment: react-query notifies on a timer
  await drainTimers();

  expect(screen.getByText("Kvällspromenad")).toBeOnTheScreen();
  expect(screen.queryByText("Något gick fel")).not.toBeOnTheScreen();
});

it("leads from an empty list to the friends", async () => {
  mockGetSharedHikes.mockResolvedValue([]);
  await show();

  await user.press(screen.getByRole("button", { name: "Mina vänner" }));

  expect(mockNavigate).toHaveBeenCalledWith("/(tabs)/(profile-stack)/user/friends");
});

it("leaves the how-to out while a request waits for an answer", async () => {
  mockGetSharedHikes.mockResolvedValue([]);
  mockIncoming = { data: incoming(1), isPending: false, isError: false };
  await show();

  expect(screen.getByText("Förfrågan 0")).toBeOnTheScreen();
  expect(screen.queryByTestId("empty-state-card")).not.toBeOnTheScreen();
});
