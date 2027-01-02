// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { getBlockedUsers, getOutgoingRequests } from "@/api/friends";
import { trackAppState } from "@/test/app-state";
import { drainTimers } from "@/test/flush";
import { BORDER_RADIUS } from "@/constants/constants";
import { FriendTitle } from "@/data/types";
import { AppDefaultTheme } from "@/constants/theme";
import { defined } from "@/test/defined";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent, within } from "@testing-library/react-native";
import FriendsScreen from "@/app/(tabs)/(profile-stack)/user/friends";

const user = userEvent.setup();

type Row = { identifier: string; nickName: string; note?: string | null; title?: FriendTitle | null };

const mockAccept = jest.fn();
const mockReject = jest.fn();
const mockSendRequest = jest.fn();
const mockRemoveFriend = jest.fn();
const mockWithdraw = jest.fn();
const mockBlock = jest.fn();
const mockGetOutgoing = jest.mocked(getOutgoingRequests);
const mockGetBlocked = jest.mocked(getBlockedUsers);
const mockUnblock = jest.fn();
const mockRefetchFriends = jest.fn();
const mockRefetchIncoming = jest.fn();

let mockFriends: { data?: Row[]; isPending: boolean; isError: boolean };
let mockIncoming: { data?: unknown[]; isPending: boolean; isError: boolean };
let mockSearch: { data?: Row[]; isPending: boolean; isError: boolean };
let mockSearchQueries: string[] = [];
const mockSearchAtoms = new Map<string, unknown>();
let mockRemovePending = false;

jest.mock("@/atoms/friends-atoms", () => {
  const { atom } = jest.requireActual("jotai");
  return {
    friendsAtom: atom(() => ({ ...mockFriends, refetch: mockRefetchFriends })),
    incomingRequestsAtom: atom(() => ({ ...mockIncoming, refetch: mockRefetchIncoming })),
    // The family caches per query key; a fresh atom on every render resubscribes and loops.
    userSearchAtomFamily: (query: string) => {
      mockSearchQueries.push(query);
      const cached = mockSearchAtoms.get(query);
      if (cached) return cached;
      const created = atom(() => mockSearch);
      mockSearchAtoms.set(query, created);
      return created;
    },
  };
});

jest.mock("@/hooks/friends/useFriendMutations", () => ({
  useFriendMutations: () => ({
    acceptMutation: { mutate: mockAccept, isPending: false },
    rejectMutation: { mutate: mockReject, isPending: false },
    sendRequestMutation: { mutate: mockSendRequest, isPending: false },
    removeFriendMutation: { mutate: mockRemoveFriend, isPending: mockRemovePending },
    withdrawRequestMutation: { mutate: mockWithdraw, isPending: false },
  }),
}));

jest.mock("@/hooks/friends/useBlockMutations", () => ({
  useBlockMutations: () => ({
    blockMutation: { mutate: mockBlock, isPending: false },
    unblockMutation: { mutate: mockUnblock, isPending: false },
  }),
}));

jest.mock("@/api/friends");

let mockWriteBlocked: "banned" | null = null;
jest.mock("@/hooks/auth/useCanWrite", () => ({
  useCanWrite: () => ({ canWrite: mockWriteBlocked === null, reason: mockWriteBlocked }),
}));

let mockShares: unknown[] = [];
jest.mock("@/hooks/shared-hikes/useSharedHikes", () => ({
  useSharedHikes: (select?: (hikes: unknown[]) => unknown) => ({ data: select ? select(mockShares) : mockShares }),
}));

const mockNavigate = jest.fn();
jest.mock("expo-router", () => ({
  router: { back: jest.fn(), navigate: (...args: unknown[]) => mockNavigate(...args) },
  useRouter: () => ({ back: jest.fn(), navigate: jest.fn() }),
}));

jest.mock("@/utils/navigation", () => ({ guardedNavigate: (fn: () => void) => fn() }));

function friend(nickName: string, identifier = `id-${nickName}`): Row {
  return { identifier, nickName };
}

function incomingRequest(nickName: string, createdAt = "2026-09-18T09:00:00Z") {
  return { requesterIdentifier: `id-${nickName}`, requesterNickName: nickName, createdAt };
}

async function openBlockFromMenu() {
  await user.press(screen.getByRole("button", { name: "Fler val för Grima" }));
  await user.press(screen.getByText("Blockera"));
}

function sharedHike(hikeName: string, sharedByIdentifier: string, sharedAt: string) {
  return { hikeIdentifier: `hike-${hikeName}`, hikeName, sharedByIdentifier, sharedAt };
}

function blockedUser(nickName: string) {
  return { identifier: `id-${nickName}`, nickName, blockedAt: "2026-09-18T09:00:00Z" };
}

function outgoingRequest(nickName: string) {
  return { receiverIdentifier: `id-${nickName}`, receiverNickName: nickName, createdAt: "2026-10-15T10:00:00Z" };
}

async function show() {
  const rendered = await renderWithProviders(<FriendsScreen />);
  // Not the title: the failed list carries "Vänner" too, and queryByText throws on two matches.
  await screen.findByPlaceholderText("Sök användare");
  return rendered;
}

async function searchFor(query: string) {
  await user.type(screen.getByPlaceholderText("Sök användare"), query);
}

// Each action button names itself, since the icon inside is hidden from accessibility.
function actionButton(label: string, index = 0) {
  return defined(screen.getAllByLabelText(label)[index], label);
}

beforeEach(() => {
  mockSearchQueries = [];
  mockSearchAtoms.clear();
  mockRemovePending = false;
  mockWriteBlocked = null;
  mockShares = [];
  mockFriends = { data: [friend("bertil"), friend("cissi")], isPending: false, isError: false };
  mockIncoming = { data: [], isPending: false, isError: false };
  mockSearch = { data: [], isPending: false, isError: false };
  mockGetOutgoing.mockResolvedValue([]);
  mockGetBlocked.mockResolvedValue([]);
});

it("lists the friends there are", async () => {
  await show();

  expect(screen.getByText("Vänner (2)")).toBeOnTheScreen();
  expect(screen.getByText("bertil")).toBeOnTheScreen();
  expect(screen.getByText("cissi")).toBeOnTheScreen();
});

it("shows a friend's note beside the name", async () => {
  mockFriends = { data: [{ ...friend("bertil"), note: "Grannen" }, friend("cissi")], isPending: false, isError: false };
  await show();

  expect(screen.getAllByTestId("friend-note")).toHaveLength(1);
  expect(screen.getByText("Grannen")).toBeOnTheScreen();
});

it("shows a friend's title under the name, and reads it out with the name", async () => {
  mockFriends.data = [
    { ...friend("Sam"), title: { titleKey: "area.complete.7", areaName: "Fylke" } },
    { ...friend("Frodo"), title: null },
  ];

  await renderWithProviders(<FriendsScreen />);

  expect(screen.getByText("Hemma på Fylke")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Sam, Hemma på Fylke" })).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Frodo" })).toBeOnTheScreen();
});

it("says so when there are none", async () => {
  mockFriends = { data: [], isPending: false, isError: false };
  await show();

  expect(screen.getByText("Hitta dina vänner")).toBeOnTheScreen();
});

// keep-comment: two letters is the shortest nickname, so it must already show results
it("shows results from two characters", async () => {
  await show();

  await searchFor("b");
  expect(screen.queryByText("Sökresultat")).not.toBeOnTheScreen();

  mockSearch = { data: [friend("bo")], isPending: false, isError: false };
  await searchFor("bo");

  expect(screen.getByText("Sökresultat")).toBeOnTheScreen();
  expect(screen.getByText("bo")).toBeOnTheScreen();
});

it("clears the search with the cross in the field", async () => {
  mockSearch = { data: [friend("bo")], isPending: false, isError: false };
  await show();
  await searchFor("bo");

  await user.press(screen.getByRole("button", { name: "Rensa" }));

  expect(screen.queryByText("Sökresultat")).not.toBeOnTheScreen();
});

it("sends a request to the user that was picked", async () => {
  mockSearch = { data: [friend("bengt")], isPending: false, isError: false };
  await show();
  await searchFor("ber");

  await user.press(actionButton("Skicka vänförfrågan"));

  expect(mockSendRequest).toHaveBeenCalledWith("bengt");
});

// A result that is already a friend, or already asked, does not offer to ask again.
it("offers no second request to someone already asked or already a friend", async () => {
  mockSearch = { data: [friend("bertil"), friend("dora")], isPending: false, isError: false };
  mockGetOutgoing.mockResolvedValue([outgoingRequest("dora")]);
  await show();
  await searchFor("bertil");

  // The two states that replace the button are plain icons, with no action to name.
  expect(screen.getByTestId("icon-account-check", { includeHiddenElements: true })).toBeOnTheScreen();
  expect(screen.getByTestId("icon-clock-outline", { includeHiddenElements: true })).toBeOnTheScreen();
  expect(screen.queryByLabelText("Skicka vänförfrågan")).not.toBeOnTheScreen();
});

it("answers an incoming request with the requester's own identifier", async () => {
  mockIncoming = { data: [incomingRequest("erik"), incomingRequest("frida")], isPending: false, isError: false };
  await show();

  await user.press(actionButton("Acceptera vänförfrågan", 1));
  expect(mockAccept).toHaveBeenCalledWith("id-frida");

  await user.press(actionButton("Avvisa vänförfrågan", 0));
  expect(mockReject).toHaveBeenCalledWith("id-erik");
});

it("sets each incoming request on its own plate, with who asked and when, and counts them in the heading", async () => {
  const yesterday = new Date(Date.now() - 86400000).toISOString();
  mockIncoming = {
    data: [incomingRequest("erik", yesterday), incomingRequest("frida")],
    isPending: false,
    isError: false,
  };
  await show();

  expect(screen.getByText("Vänförfrågningar")).toBeOnTheScreen();
  expect(screen.getByTestId("friend-requests-badge")).toHaveTextContent("2");
  expect(screen.getByTestId("friend-request-id-erik")).toHaveStyle({
    paddingHorizontal: 12,
    borderRadius: BORDER_RADIUS,
    backgroundColor: AppDefaultTheme.colors.surface,
  });
  expect(screen.getByTestId("friend-requests-card")).not.toHaveStyle({
    backgroundColor: AppDefaultTheme.colors.surface,
  });
  expect(screen.getByText("vill bli din vän · igår")).toBeOnTheScreen();
  expect(screen.getByText("vill bli din vän · 2026-09-18")).toBeOnTheScreen();
});

it("says yesterday for a request and a shared walk once the app comes back the day after", async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 28, 20) });
  const comeBack = trackAppState();
  const today = new Date().toISOString();
  mockIncoming = { data: [incomingRequest("erik", today)], isPending: false, isError: false };
  mockShares = [sharedHike("Rya åsar", "id-bertil", today)];
  await show();
  expect(screen.getByText("vill bli din vän · idag")).toBeOnTheScreen();

  jest.setSystemTime(new Date(2026, 11, 29, 8));
  await comeBack();

  expect(screen.getByText("vill bli din vän · igår")).toBeOnTheScreen();
  expect(screen.getByText(/Rya åsar.*igår/)).toBeOnTheScreen();
});

describe("a banned account", () => {
  it("is told why instead of sending a request", async () => {
    mockWriteBlocked = "banned";
    mockSearch = { data: [friend("bengt")], isPending: false, isError: false };
    await show();
    await searchFor("ber");

    await user.press(actionButton("Skicka vänförfrågan"));

    expect(mockSendRequest).not.toHaveBeenCalled();
    expect(screen.getByText("Du har blivit avstängd")).toBeOnTheScreen();
  });

  it("is told why instead of accepting, but can still reject", async () => {
    mockWriteBlocked = "banned";
    mockIncoming = { data: [incomingRequest("erik")], isPending: false, isError: false };
    await show();

    await user.press(actionButton("Acceptera vänförfrågan"));
    expect(mockAccept).not.toHaveBeenCalled();
    expect(screen.getByText("Du har blivit avstängd")).toBeOnTheScreen();

    await user.press(actionButton("Avvisa vänförfrågan"));
    expect(mockReject).toHaveBeenCalledWith("id-erik");
  });
});

describe("a friend row", () => {
  it("opens that friend's profile", async () => {
    await show();

    await user.press(screen.getByLabelText("cissi"));

    expect(mockNavigate).toHaveBeenCalledWith({
      pathname: "/(tabs)/(profile-stack)/user/friend/[identifier]",
      params: { identifier: "id-cissi" },
    });
  });

  it("names the newest hike that friend shared, and only theirs", async () => {
    mockShares = [
      sharedHike("Rya åsar", "id-bertil", "2026-08-01T10:00:00Z"),
      sharedHike("Kypesjön runt", "id-bertil", "2026-09-01T10:00:00Z"),
      sharedHike("Öresjö runt", "id-someone-else", "2026-10-01T10:00:00Z"),
    ];
    await show();

    expect(screen.getByText("Delade Kypesjön runt · 2026-09-01")).toBeOnTheScreen();
    expect(screen.queryByText(/Rya åsar/)).not.toBeOnTheScreen();
    expect(screen.queryByText(/Öresjö runt/)).not.toBeOnTheScreen();
    expect(screen.getByText("Inga delade turer än")).toBeOnTheScreen();
  });

  it("offers no way to remove or block, which live on the profile", async () => {
    await show();

    expect(screen.queryByLabelText("Ta bort vän")).not.toBeOnTheScreen();
    expect(screen.queryByTestId("block-friend")).not.toBeOnTheScreen();
  });
});

// Every list is a preview of five with the rest behind a button.
it("caps each list at five rows and expands on request", async () => {
  mockFriends = {
    data: Array.from({ length: 7 }, (_, i) => friend(`vän-${i}`)),
    isPending: false,
    isError: false,
  };
  await show();

  expect(screen.getByText("vän-4")).toBeOnTheScreen();
  expect(screen.queryByText("vän-5")).not.toBeOnTheScreen();

  await user.press(screen.getByText("Visa alla (7)"));
  expect(screen.getByText("vän-6")).toBeOnTheScreen();

  await user.press(screen.getByText("Visa färre"));
  expect(screen.queryByText("vän-5")).not.toBeOnTheScreen();
});

// Each list fetches on its own, so one failing must not take the others with it.
it("keeps a failed list to itself, and offers it a retry", async () => {
  mockFriends = { data: undefined, isPending: false, isError: true };
  mockIncoming = { data: [incomingRequest("erik")], isPending: false, isError: false };
  await show();

  expect(screen.getByText(/Kunde inte hämta/)).toBeOnTheScreen();
  expect(screen.getByText("erik")).toBeOnTheScreen();

  await user.press(screen.getByText("Försök igen"));
  expect(mockRefetchFriends).toHaveBeenCalledTimes(1);
});

it("shows the sent requests with a way to take them back", async () => {
  mockGetOutgoing.mockResolvedValue([outgoingRequest("dora")]);
  await show();
  await screen.findByText("dora");

  expect(screen.getByText("Skickade (1)")).toBeOnTheScreen();

  await user.press(actionButton("Ångra skickad förfrågan"));
  expect(screen.getByText(/dra tillbaka din vänförfrågan till dora/)).toBeOnTheScreen();
  expect(mockWithdraw).not.toHaveBeenCalled();

  await user.press(screen.getByText("Avbryt"));
  expect(mockWithdraw).not.toHaveBeenCalled();

  await user.press(actionButton("Ångra skickad förfrågan"));
  const confirm = screen.getAllByText("Dra tillbaka").at(-1);
  if (!confirm) throw new Error("expected a confirm button");
  await user.press(confirm);

  expect(mockWithdraw).toHaveBeenCalledWith("id-dora");
  expect(mockRemoveFriend).not.toHaveBeenCalled();
});

describe("blocking a requester", () => {
  // keep-comment: blocking is invisible to the other person, so the press must only ask
  it("asks before it blocks, and names who", async () => {
    mockIncoming = { data: [incomingRequest("Grima")], isPending: false, isError: false };
    await show();

    expect(screen.queryByText("Blockera")).not.toBeOnTheScreen();
    await openBlockFromMenu();

    expect(screen.getByText("Blockera Grima?")).toBeOnTheScreen();
    expect(mockBlock).not.toHaveBeenCalled();
  });

  it("blocks once the question is answered", async () => {
    mockIncoming = { data: [incomingRequest("Grima")], isPending: false, isError: false };
    await show();

    await openBlockFromMenu();
    await user.press(screen.getByRole("button", { name: "Blockera" }));

    expect(mockBlock).toHaveBeenCalledWith("id-Grima");
  });
});

describe("the blocked section", () => {
  async function openBlocked(label: string) {
    await show();
    await screen.findByText(label);
    await user.press(screen.getByText(label));
  }

  it("stays away entirely when nobody is blocked", async () => {
    await show();
    await drainTimers();

    expect(screen.queryByTestId("toggle-blocked")).not.toBeOnTheScreen();
    expect(screen.queryAllByTestId("blocked-row")).toHaveLength(0);
  });

  it("stays folded until asked for", async () => {
    mockGetBlocked.mockResolvedValue([blockedUser("Grima")]);
    await show();
    await screen.findByTestId("toggle-blocked");

    expect(screen.queryAllByTestId("blocked-row")).toHaveLength(0);
  });

  it("lists who is blocked, and when", async () => {
    mockGetBlocked.mockResolvedValue([blockedUser("Grima"), blockedUser("Bill")]);
    await openBlocked("Blockerade (2)");

    expect(screen.getAllByTestId("blocked-row")).toHaveLength(2);
    expect(screen.getByText("Grima")).toBeOnTheScreen();
    expect(screen.getByText("Bill")).toBeOnTheScreen();
    expect(screen.getAllByText("Blockerad 2026-09-18")).toHaveLength(2);
  });

  it("unblocks the person whose row was pressed", async () => {
    mockGetBlocked.mockResolvedValue([blockedUser("Grima"), blockedUser("Bill")]);
    await openBlocked("Blockerade (2)");

    const bill = defined(screen.getAllByTestId("blocked-row")[1], "Bill's row");
    await user.press(within(bill).getByRole("button", { name: "Häv blockering" }));

    expect(mockUnblock).toHaveBeenCalledWith("id-Bill");
  });

  it("offers a retry rather than an empty section when the list fails to load", async () => {
    mockGetBlocked.mockRejectedValue(new Error("nope"));
    await openBlocked("Blockerade");

    expect(screen.getByText("Kunde inte hämta blockerade användare")).toBeOnTheScreen();
    expect(screen.queryAllByTestId("blocked-row")).toHaveLength(0);
  });
});

it("leaves the how-to out while a request waits for an answer", async () => {
  mockFriends = { data: [], isPending: false, isError: false };
  mockIncoming = { data: [incomingRequest("Grima")], isPending: false, isError: false };
  await show();

  expect(screen.getByText("Grima")).toBeOnTheScreen();
  expect(screen.queryByTestId("empty-state-card")).not.toBeOnTheScreen();
});

it("holds the how-to back until the requests are in", async () => {
  mockFriends = { data: [], isPending: false, isError: false };
  mockIncoming = { data: undefined, isPending: true, isError: false };
  await show();

  expect(screen.queryByTestId("empty-state-card")).not.toBeOnTheScreen();
});

it("shows the error rather than the how-to when the friends could not be fetched", async () => {
  mockFriends = { data: [], isPending: false, isError: true };
  await show();

  expect(screen.getByText("Kunde inte hämta vänner")).toBeOnTheScreen();
  expect(screen.queryByTestId("empty-state-card")).not.toBeOnTheScreen();
});
