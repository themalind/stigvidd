// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { createHike } from "@/api/hikes";
import { userAtom } from "@/atoms/auth-atoms";
import { isAutoSaveHeldAtom } from "@/atoms/hike-atoms";
import { snackbarAtom } from "@/atoms/snackbar-atoms";
import WalkAutoSaver from "@/components/hike/walk-auto-saver";
import { ActiveHike, AuthUser } from "@/data/types";
import { clearHikeState, mutateHikeState, readHikeState } from "@/services/location-task";
import { deferred } from "@/test/deferred";
import { drainTimers } from "@/test/flush";
import { RYA } from "@/test/fixtures/trail";
import { renderWithProviders } from "@/test/render";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { onlineManager } from "@tanstack/react-query";
import { act, waitFor } from "@testing-library/react-native";

jest.mock("@/api/hikes");
const mockCreateHike = jest.mocked(createHike);

jest.mock("@/hooks/achievements/unseen-badges", () => ({ refetchUnseenBadgesAfterSave: jest.fn() }));
jest.mock("@/hooks/achievements/useAchievements", () => ({
  refetchAchievementsAfterSave: jest.fn(),
  refetchAchievementsAfterTrailWalk: jest.fn(),
}));
jest.mock("@/hooks/achievements/useTrailProgress", () => ({ refetchTrailProgressAfterSave: jest.fn() }));

const START = 1_700_000_000_000;
const WALKED = {
  coordinates: [0, 1, 2].map((i) => ({
    data: { latitude: 57.72 + i * 0.001, longitude: 12.94 },
    timeStamp: START + i * 60_000,
  })),
  distance: 222,
  startTime: START,
  endTime: START + 120_000,
};

const USER: AuthUser = { id: "user-a", email: "a@example.com", username: "a" };

function show(user = USER) {
  return renderWithProviders(<WalkAutoSaver />, { initialAtoms: [[userAtom, user]] });
}

function store(hike: Partial<ActiveHike>) {
  return mutateHikeState(() => ({
    isTracking: false,
    currentSegment: null,
    hike: { segments: [WALKED], totalDistance: 222, totalTime: 120_000, trail: RYA, userId: USER.id, ...hike },
  }));
}

beforeEach(async () => {
  await clearHikeState();
  mockCreateHike.mockResolvedValue({ success: true });
});

afterEach(() => onlineManager.setOnline(true));

it("saves a walk that reached the trail's end, and keeps it for its celebration", async () => {
  await show();

  await act(() => store({ trailEnd: "reached", autoSave: "waiting" }));

  await waitFor(async () => expect((await readHikeState()).hike.autoSave).toBe("saved"));
  expect(mockCreateHike).toHaveBeenCalledTimes(1);
  expect(mockCreateHike).toHaveBeenCalledWith(
    expect.objectContaining({ name: "Rya åsar", trailIdentifier: "rya", duration: 120_000 }),
  );
  expect((await readHikeState()).hike.segments).toHaveLength(1);
});

it("saves a shared hike's walk as a walk of that hike, not of a trail", async () => {
  await store({
    trail: { identifier: "hike-1", name: "Kvällspromenad", stack: "profile", isSharedHike: true },
    trailEnd: "reached",
    autoSave: "waiting",
  });

  await show();

  await waitFor(() => expect(mockCreateHike).toHaveBeenCalledTimes(1));
  const request = mockCreateHike.mock.calls[0]?.[0];
  expect(request?.sharedHikeIdentifier).toBe("hike-1");
  expect(request?.trailIdentifier).toBeUndefined();
});

it.each([
  { walk: "left halfway and ended after an hour", trailEnd: undefined },
  { walk: "whose celebration is already closed", trailEnd: "closed" as const },
])("saves and clears a walk $walk, and says so", async ({ trailEnd }) => {
  await store({ trailEnd, autoSave: "waiting" });

  const { store: atoms } = await show();

  await waitFor(() =>
    expect(atoms.get(snackbarAtom)).toMatchObject({ type: "success", message: "Turen på Rya åsar är sparad." }),
  );
  expect(mockCreateHike).toHaveBeenCalledTimes(1);
  expect((await readHikeState()).hike.segments).toEqual([]);
});

it("leaves a walk the user has paused alone", async () => {
  await store({});

  await show();
  await drainTimers();

  expect(mockCreateHike).not.toHaveBeenCalled();
  expect((await readHikeState()).hike.segments).toHaveLength(1);
});

it("clears a walk that was saved just before the app was closed, without saving it again", async () => {
  await store({ trailEnd: "closed", autoSave: "saved" });

  await show();

  await waitFor(async () => expect((await readHikeState()).hike.segments).toEqual([]));
  expect(mockCreateHike).not.toHaveBeenCalled();
});

it("keeps a saved walk for its celebration when the app is opened again", async () => {
  await store({ trailEnd: "reached", autoSave: "saved" });

  await show();
  await drainTimers();

  expect((await readHikeState()).hike.segments).toHaveLength(1);
});

it("keeps another walk that has come to wait while the first was being saved", async () => {
  const save = deferred<{ success: boolean }>();
  mockCreateHike.mockReturnValueOnce(save.promise);
  await store({ autoSave: "waiting" });
  await show();
  await waitFor(() => expect(mockCreateHike).toHaveBeenCalledTimes(1));

  await act(() => store({ autoSave: "waiting", segments: [{ ...WALKED, startTime: START + 1 }] }));
  await act(async () => save.resolve({ success: true }));
  await drainTimers();

  const { hike } = await readHikeState();
  expect(hike.segments).toHaveLength(1);
  expect(hike.autoSave).toBe("waiting");
});

it("does not say that a saved walk failed when the phone cannot store that it is saved", async () => {
  await store({ trailEnd: "reached", autoSave: "waiting" });
  jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error("disk full"));

  const { store: atoms } = await show();
  await waitFor(() => expect(mockCreateHike).toHaveBeenCalledTimes(1));
  await drainTimers();

  expect((await readHikeState()).hike.autoSave).toBe("waiting");
  expect(atoms.get(snackbarAtom).type).not.toBe("error");
});

it("waits while the user trims or discards the walk, also when the connection is back, and saves when they back out", async () => {
  onlineManager.setOnline(false);
  await store({ autoSave: "waiting" });
  const { store: atoms } = await show();
  await act(async () => atoms.set(isAutoSaveHeldAtom, true));

  await act(async () => onlineManager.setOnline(true));
  await drainTimers();
  expect(mockCreateHike).not.toHaveBeenCalled();

  await act(async () => atoms.set(isAutoSaveHeldAtom, false));
  await waitFor(() => expect(mockCreateHike).toHaveBeenCalledTimes(1));
});

it("waits while offline, and saves when the connection is back", async () => {
  onlineManager.setOnline(false);
  await store({ trailEnd: "reached", autoSave: "waiting" });
  await show();
  await drainTimers();
  expect(mockCreateHike).not.toHaveBeenCalled();

  await act(async () => onlineManager.setOnline(true));

  await waitFor(async () => expect((await readHikeState()).hike.autoSave).toBe("saved"));
});

it("keeps a walk that could not be saved, and sends the same one again", async () => {
  mockCreateHike.mockRejectedValueOnce(new Error("down"));
  await store({ trailEnd: "reached", autoSave: "waiting" });
  await show();
  await waitFor(() => expect(mockCreateHike).toHaveBeenCalledTimes(1));
  await drainTimers();
  expect((await readHikeState()).hike.autoSave).toBe("waiting");

  await act(async () => onlineManager.setOnline(false));
  await act(async () => onlineManager.setOnline(true));

  await waitFor(async () => expect((await readHikeState()).hike.autoSave).toBe("saved"));
  const [first, second] = mockCreateHike.mock.calls;
  expect(second?.[0].clientRequestId).toBe(first?.[0].clientRequestId);
});

it("clears another user's walk that is saved already", async () => {
  await store({ trailEnd: "reached", autoSave: "saved" });

  await show({ ...USER, id: "user-b" });

  await waitFor(async () => expect((await readHikeState()).hike.segments).toEqual([]));
  expect(mockCreateHike).not.toHaveBeenCalled();
});

it("leaves another user's walk for them, and saves nothing to this account", async () => {
  await store({ trailEnd: "reached", autoSave: "waiting" });

  await show({ ...USER, id: "user-b" });
  await drainTimers();

  expect(mockCreateHike).not.toHaveBeenCalled();
  expect((await readHikeState()).hike.autoSave).toBe("waiting");
});
