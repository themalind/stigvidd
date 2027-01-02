// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { track } from "@/services/analytics";
import { useAchievementSettings } from "@/hooks/achievements/useAchievementSettings";
import { renderHookWithProviders } from "@/test/render";
import { act, waitFor } from "@testing-library/react-native";

const mockSetEnabled = jest.fn();
const mockDeleteAll = jest.fn();
const mockShowTitle = jest.fn();
const mockChooseTitle = jest.fn();
jest.mock("@/api/achievements", () => ({
  getAchievementSettings: () => new Promise(() => {}),
  setAchievementsEnabled: (...args: unknown[]) => mockSetEnabled(...args),
  chooseAchievementTitle: (...args: unknown[]) => mockChooseTitle(...args),
  showTitleToFriends: (...args: unknown[]) => mockShowTitle(...args),
  deleteAllAchievements: (...args: unknown[]) => mockDeleteAll(...args),
}));

const mockTrack = jest.mocked(track);
jest.mock("@/services/analytics");

const mockRefetchUnseen = jest.fn();
jest.mock("@/hooks/achievements/unseen-badges", () => ({
  refetchUnseenBadges: (...args: unknown[]) => mockRefetchUnseen(...args),
}));

const BADGES = ["achievements", "badges"] as const;
const FRIENDS = ["friends", "me"] as const;
const PROGRESS = ["achievements", "trails", "rya", "progress"] as const;

async function setup() {
  const { result, queryClient } = await renderHookWithProviders(() => useAchievementSettings());
  // keep-comment: the harness's gcTime 0 drops unobserved data, and Infinity schedules no timer
  queryClient.setQueryDefaults(["achievements"], { gcTime: Infinity });
  queryClient.setQueryData(BADGES, { achievements: [], totalKm: 12 });
  queryClient.setQueryData(PROGRESS, { coveragePercent: 40, timesCompleted: 0, coveredParts: [] });
  return { result, queryClient };
}

it("counts turning on and turning off, and whether everything was deleted", async () => {
  const { result } = await setup();

  mockSetEnabled.mockResolvedValue({ enabled: true });
  await act(async () => {
    await result.current.setEnabled.mutateAsync(true);
  });
  mockSetEnabled.mockResolvedValue({ enabled: false });
  await act(async () => {
    await result.current.setEnabled.mutateAsync(false);
  });
  mockDeleteAll.mockResolvedValue(undefined);
  await act(async () => {
    await result.current.deleteAll.mutateAsync();
  });

  expect(mockTrack.mock.calls).toEqual([
    ["achievements.turned_on", {}],
    ["achievements.turned_off", { deleted: false }],
    ["achievements.turned_off", { deleted: true }],
  ]);
});

it("asks for the badges of earlier walks when turned on, and not when turned off", async () => {
  const { result, queryClient } = await setup();

  mockSetEnabled.mockResolvedValue({ enabled: false });
  await act(async () => {
    await result.current.setEnabled.mutateAsync(false);
  });
  expect(mockRefetchUnseen).not.toHaveBeenCalled();

  mockSetEnabled.mockResolvedValue({ enabled: true });
  await act(async () => {
    await result.current.setEnabled.mutateAsync(true);
  });
  expect(mockRefetchUnseen).toHaveBeenCalledWith(queryClient);
});

it.each([
  ["achievements are turned on", "setEnabled", true],
  ["achievements are turned off", "setEnabled", false],
  ["the user's own title is shown to friends", "showTitle", true],
  ["the user's own title is hidden from friends", "showTitle", false],
] as const)("reads the friends' titles again when %s", async (_case, name, value) => {
  const { result, queryClient } = await setup();
  queryClient.setQueryDefaults(["friends"], { gcTime: Infinity });
  queryClient.setQueryData(FRIENDS, []);
  mockSetEnabled.mockResolvedValue({ enabled: value });
  mockShowTitle.mockResolvedValue({ enabled: true });

  await act(async () => {
    await result.current[name].mutateAsync(value);
  });

  expect(queryClient.getQueryState(FRIENDS)?.isInvalidated).toBe(true);
});

it("stays off when a title saved before the turning off is answered after it", async () => {
  const { result, queryClient } = await setup();
  mockSetEnabled.mockResolvedValue({ enabled: false });
  mockShowTitle.mockResolvedValue({ enabled: true, showTitleToFriends: true });
  mockChooseTitle.mockResolvedValue({ enabled: true, selectedTitleKey: "time.night" });

  await act(async () => {
    await result.current.setEnabled.mutateAsync(false);
    await result.current.showTitle.mutateAsync(true);
    await result.current.chooseTitle.mutateAsync("time.night");
  });

  expect(queryClient.getQueryData(["achievements", "settings"])).toEqual({
    enabled: false,
    selectedTitleKey: "time.night",
    showTitleToFriends: true,
  });
});

it("counts nothing when the change fails", async () => {
  const { result } = await setup();
  mockSetEnabled.mockRejectedValue(new Error("nere"));

  await act(async () => {
    await result.current.setEnabled.mutateAsync(true).catch(() => undefined);
  });

  expect(mockTrack).not.toHaveBeenCalled();
});

it("counts what the server stored, not what was asked for", async () => {
  const { result } = await setup();
  mockSetEnabled.mockResolvedValue({ enabled: false });

  await act(async () => {
    await result.current.setEnabled.mutateAsync(true);
  });

  expect(mockTrack.mock.calls).toEqual([["achievements.turned_off", { deleted: false }]]);
});

it("drops the cached badges and trail progress when turned off, and keeps the settings it was given", async () => {
  const { result, queryClient } = await setup();
  mockSetEnabled.mockResolvedValue({ enabled: false });

  await act(async () => {
    await result.current.setEnabled.mutateAsync(false);
  });

  expect(queryClient.getQueryState(BADGES)).toBeUndefined();
  expect(queryClient.getQueryState(PROGRESS)).toBeUndefined();
  expect(queryClient.getQueryData(["achievements", "settings"])).toEqual({ enabled: false });
});

it("marks the badges and trail progress stale when turned on, but not the settings", async () => {
  const { result, queryClient } = await setup();
  mockSetEnabled.mockResolvedValue({ enabled: true });

  await act(async () => {
    await result.current.setEnabled.mutateAsync(true);
  });
  await waitFor(() => expect(queryClient.getQueryState(BADGES)?.isInvalidated).toBe(true));

  expect(queryClient.getQueryState(PROGRESS)?.isInvalidated).toBe(true);
  expect(queryClient.getQueryState(["achievements", "settings"])?.isInvalidated).toBe(false);
});
