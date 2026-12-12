// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { achievementSettingsQueryKey, useAchievementSettings } from "@/hooks/achievements/useAchievementSettings";
import { flushUntil } from "@/test/flush";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react-native";
import { ReactNode } from "react";

const mockSetEnabled = jest.fn();
const mockDeleteAll = jest.fn();
jest.mock("@/api/achievements", () => ({
  getAchievementSettings: () => new Promise(() => {}),
  setAchievementsEnabled: (...args: unknown[]) => mockSetEnabled(...args),
  deleteAllAchievements: (...args: unknown[]) => mockDeleteAll(...args),
}));

const mockTrack = jest.fn();
jest.mock("@/services/analytics", () => ({ track: (...args: unknown[]) => mockTrack(...args) }));

const BADGES = ["achievements", "badges"] as const;
const PROGRESS = ["achievements", "trails", "rya", "progress"] as const;

async function setup() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  queryClient.setQueryData(BADGES, { achievements: [], totalKm: 12 });
  queryClient.setQueryData(PROGRESS, { coveragePercent: 40, timesCompleted: 0, coveredParts: [] });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const { result } = await renderHook(() => useAchievementSettings(), { wrapper });
  return { result, queryClient };
}

beforeEach(() => {
  jest.clearAllMocks();
});

it("counts turning on and turning off, and whether everything was deleted", async () => {
  const { result } = await setup();

  mockSetEnabled.mockResolvedValue({ enabled: true, showSecret: false });
  await act(async () => {
    await result.current.setEnabled.mutateAsync(true);
  });
  mockSetEnabled.mockResolvedValue({ enabled: false, showSecret: false });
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
  mockSetEnabled.mockResolvedValue({ enabled: false, showSecret: false });

  await act(async () => {
    await result.current.setEnabled.mutateAsync(true);
  });

  expect(mockTrack.mock.calls).toEqual([["achievements.turned_off", { deleted: false }]]);
});

it("drops the cached badges and trail progress when turned off, and keeps the settings it was given", async () => {
  const { result, queryClient } = await setup();
  mockSetEnabled.mockResolvedValue({ enabled: false, showSecret: false });

  await act(async () => {
    await result.current.setEnabled.mutateAsync(false);
  });

  expect(queryClient.getQueryState(BADGES)).toBeUndefined();
  expect(queryClient.getQueryState(PROGRESS)).toBeUndefined();
  expect(queryClient.getQueryData(achievementSettingsQueryKey)).toEqual({ enabled: false, showSecret: false });
});

it("marks the badges and trail progress stale when turned on, but not the settings", async () => {
  const { result, queryClient } = await setup();
  mockSetEnabled.mockResolvedValue({ enabled: true, showSecret: false });

  await act(async () => {
    await result.current.setEnabled.mutateAsync(true);
  });
  await flushUntil(() => queryClient.getQueryState(BADGES)?.isInvalidated);

  expect(queryClient.getQueryState(BADGES)?.isInvalidated).toBe(true);
  expect(queryClient.getQueryState(PROGRESS)?.isInvalidated).toBe(true);
  expect(queryClient.getQueryState(achievementSettingsQueryKey)?.isInvalidated).toBe(false);
});
