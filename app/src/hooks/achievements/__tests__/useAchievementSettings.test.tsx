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
jest.mock("@/api/achievements", () => ({
  getAchievementSettings: () => new Promise(() => {}),
  setAchievementsEnabled: (...args: unknown[]) => mockSetEnabled(...args),
}));

const BADGES = ["achievements", "badges"] as const;
const PROGRESS = ["achievements", "trails", "rya", "progress"] as const;

it("marks the badges and trail progress stale when turned off, and keeps the settings it was given", async () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
  queryClient.setQueryData(BADGES, { achievements: [], totalKm: 12 });
  queryClient.setQueryData(PROGRESS, { coveragePercent: 40, timesCompleted: 0, coveredParts: [] });
  mockSetEnabled.mockResolvedValue({ enabled: false, showSecret: false });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const { result } = await renderHook(() => useAchievementSettings(), { wrapper });

  await act(async () => {
    await result.current.setEnabled.mutateAsync(false);
  });
  await flushUntil(() => queryClient.getQueryState(BADGES)?.isInvalidated);

  expect(queryClient.getQueryState(BADGES)?.isInvalidated).toBe(true);
  expect(queryClient.getQueryState(PROGRESS)?.isInvalidated).toBe(true);
  expect(queryClient.getQueryState(achievementSettingsQueryKey)?.isInvalidated).toBe(false);
  expect(queryClient.getQueryData(achievementSettingsQueryKey)).toEqual({ enabled: false, showSecret: false });
});
