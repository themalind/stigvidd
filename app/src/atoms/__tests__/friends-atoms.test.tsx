// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { incomingSharedHike } from "@/test/fixtures/hike";
import { getIncomingSharedHikes } from "@/api/shared-hikes";
import { getFriends, getIncomingRequests, searchUsers } from "@/api/friends";
import { waitFor } from "@testing-library/react-native";
import { userAtom } from "@/atoms/auth-atoms";
import {
  friendsAtom,
  incomingRequestsAtom,
  incomingSharedHikesAtom,
  pendingNotificationsCountAtom,
  userSearchAtomFamily,
} from "@/atoms/friends-atoms";
import { FRIENDS_STALE_TIME, REQUESTS_STALE_TIME } from "@/constants/cache";
import { AuthUser } from "@/data/types";
import { settle } from "@/test/flush";
import { staleTimeOf } from "@/test/query";
import { renderWithProviders } from "@/test/render";
import { Atom, useAtomValue } from "jotai";

const mockGetIncomingRequests = jest.mocked(getIncomingRequests);
const mockGetFriends = jest.mocked(getFriends);
const mockSearchUsers = jest.mocked(searchUsers);
const mockGetIncomingSharedHikes = jest.mocked(getIncomingSharedHikes);

jest.mock("@/api/friends");

jest.mock("@/api/shared-hikes");

const USER = { id: "u1" } as AuthUser;

interface QueryResult {
  data?: unknown[];
  isSuccess: boolean;
  isError: boolean;
  fetchStatus: string;
}

// A query atom only fetches once something subscribes to it, so a mounted probe drives it.
async function renderQuery(queryAtom: Atom<unknown>, user: AuthUser | null = USER) {
  let result!: QueryResult;
  function Probe() {
    result = useAtomValue<QueryResult>(queryAtom as never);
    return null;
  }

  const rendered = await renderWithProviders(<Probe />, { initialAtoms: [[userAtom, user]] });
  return {
    ...rendered,
    result: () => result,
    settled: () => waitFor(() => expect(result.isSuccess || result.isError).toBeTruthy()),
  };
}

async function renderBadge(user: AuthUser | null = USER) {
  let count = -1;
  function Probe() {
    count = useAtomValue(pendingNotificationsCountAtom);
    return null;
  }

  const rendered = await renderWithProviders(<Probe />, { initialAtoms: [[userAtom, user]] });
  return { ...rendered, count: () => count };
}

function friendRequest(requesterIdentifier: string) {
  return { requesterIdentifier, requesterNickName: "Alva", createdAt: "2026-10-15T10:00:00Z" };
}

beforeEach(() => {
  mockGetIncomingRequests.mockResolvedValue([friendRequest("u2")]);
  mockGetFriends.mockResolvedValue([{ identifier: "u3", nickName: "Alva" }]);
  mockGetIncomingSharedHikes.mockResolvedValue([incomingSharedHike("h1")]);
  mockSearchUsers.mockResolvedValue([{ identifier: "u4", nickName: "Alva" }]);
});

describe("incoming friend requests", () => {
  it("fetches them for a signed-in user", async () => {
    const harness = await renderQuery(incomingRequestsAtom);
    await harness.settled();

    expect(harness.result().data).toEqual([friendRequest("u2")]);
  });

  it("is fresh for only a short while, so a request handled on another device soon disappears", async () => {
    const harness = await renderQuery(incomingRequestsAtom);
    await harness.settled();

    expect(staleTimeOf(harness.queryClient, ["friends", "incoming", "u1"])).toBe(REQUESTS_STALE_TIME);
  });

  it("asks for nothing at all while signed out", async () => {
    const harness = await renderQuery(incomingRequestsAtom, null);
    await settle();

    expect(mockGetIncomingRequests).not.toHaveBeenCalled();
    expect(harness.result().fetchStatus).toBe("idle");
  });

  // Two accounts on one device must not read each other's requests out of the cache.
  it("keys the cache on the user", async () => {
    const harness = await renderQuery(incomingRequestsAtom);
    await harness.settled();

    expect(harness.queryClient.getQueryCache().find({ queryKey: ["friends", "incoming", "u1"] })).toBeDefined();
  });
});

describe("incoming shared hikes", () => {
  it("fetches them for a signed-in user", async () => {
    const harness = await renderQuery(incomingSharedHikesAtom);
    await harness.settled();

    expect(harness.result().data).toEqual([incomingSharedHike("h1")]);
  });

  it("asks for nothing at all while signed out", async () => {
    await renderQuery(incomingSharedHikesAtom, null);
    await settle();

    expect(mockGetIncomingSharedHikes).not.toHaveBeenCalled();
  });

  it("is fresh for only a short while, so a share handled on another device soon disappears", async () => {
    const harness = await renderQuery(incomingSharedHikesAtom);
    await harness.settled();

    expect(staleTimeOf(harness.queryClient, ["shared-hikes", "incoming", "u1"])).toBe(REQUESTS_STALE_TIME);
  });
});

describe("the friends list", () => {
  it("fetches it for a signed-in user", async () => {
    const harness = await renderQuery(friendsAtom);
    await harness.settled();

    expect(harness.result().data).toEqual([{ identifier: "u3", nickName: "Alva" }]);
  });

  // Unlike the request lists, a friends list barely changes and keeps.
  it("holds for the shared friends stale time", async () => {
    const harness = await renderQuery(friendsAtom);
    await harness.settled();

    expect(staleTimeOf(harness.queryClient, ["friends", "u1"])).toBe(FRIENDS_STALE_TIME);
  });

  it("asks for nothing at all while signed out", async () => {
    await renderQuery(friendsAtom, null);
    await settle();

    expect(mockGetFriends).not.toHaveBeenCalled();
  });
});

describe("searching for users", () => {
  it.each([
    ["", "empty"],
    ["s", "one character"],
    ["  s  ", "whitespace around one character"],
  ])("does not search on %s (%s)", async (query) => {
    await renderQuery(userSearchAtomFamily(query));
    await settle();

    expect(mockSearchUsers).not.toHaveBeenCalled();
  });

  // keep-comment: a two-letter nickname is valid, so its owner must be findable by the whole name
  it("searches from two characters", async () => {
    const harness = await renderQuery(userSearchAtomFamily("st"));
    await harness.settled();

    expect(mockSearchUsers).toHaveBeenCalledWith("st");
    expect(harness.result().data).toEqual([{ identifier: "u4", nickName: "Alva" }]);
  });

  it("does not search while signed out", async () => {
    await renderQuery(userSearchAtomFamily("stig"), null);
    await settle();

    expect(mockSearchUsers).not.toHaveBeenCalled();
  });

  // Two searches must not share a cache entry, or the results of one show under the other.
  it("keys the cache on the search term", async () => {
    const harness = await renderQuery(userSearchAtomFamily("stig"));
    await harness.settled();

    expect(harness.queryClient.getQueryCache().find({ queryKey: ["users", "search", "u1", "stig"] })).toBeDefined();
  });
});

describe("the tab-bar badge", () => {
  it("counts both request lists together", async () => {
    mockGetIncomingRequests.mockResolvedValue([friendRequest("u2"), friendRequest("u5")]);
    mockGetIncomingSharedHikes.mockResolvedValue([incomingSharedHike("h1")]);
    const harness = await renderBadge();
    await waitFor(() => expect(harness.count()).toBe(3));
  });

  // Before either list has landed the badge must be absent, not a zero-less guess.
  it("counts nothing while the lists are still loading", async () => {
    mockGetIncomingRequests.mockReturnValue(new Promise(() => {}));
    mockGetIncomingSharedHikes.mockReturnValue(new Promise(() => {}));
    const harness = await renderBadge();

    expect(harness.count()).toBe(0);
  });

  it("counts nothing while signed out", async () => {
    const harness = await renderBadge(null);
    await settle();

    expect(harness.count()).toBe(0);
  });

  it("counts shared hikes even with no friend requests", async () => {
    mockGetIncomingRequests.mockResolvedValue([]);
    mockGetIncomingSharedHikes.mockResolvedValue([incomingSharedHike("h1"), incomingSharedHike("h2")]);
    const harness = await renderBadge();
    await waitFor(() => expect(harness.count()).toBe(2));
  });

  it("counts friend requests even with no shared hikes", async () => {
    mockGetIncomingRequests.mockResolvedValue([friendRequest("u2")]);
    mockGetIncomingSharedHikes.mockResolvedValue([]);
    const harness = await renderBadge();
    await waitFor(() => expect(harness.count()).toBe(1));
  });
});
