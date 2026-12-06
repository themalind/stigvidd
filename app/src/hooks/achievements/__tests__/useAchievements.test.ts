// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { Achievements } from "@/data/types";
import { REFETCH_ATTEMPTS, REFETCH_DELAY_MS } from "@/hooks/achievements/refetch-until-changed";
import { achievementsQueryOptions, refetchAchievementsAfterSave } from "@/hooks/achievements/useAchievements";
import { QueryClient } from "@tanstack/react-query";

const mockGetAchievements = jest.fn();

jest.mock("@/api/achievements", () => ({
  getAchievements: (...args: unknown[]) => mockGetAchievements(...args),
}));

function badges(totalKm: number): Achievements {
  return { achievements: [], totalKm };
}

let queryClient: QueryClient;

async function refetchToEnd() {
  const done = refetchAchievementsAfterSave(queryClient);
  await jest.advanceTimersByTimeAsync(REFETCH_ATTEMPTS * REFETCH_DELAY_MS);
  await done;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
});

afterEach(() => {
  jest.useRealTimers();
});

it("asks nothing when no badges are shown", async () => {
  await refetchToEnd();

  expect(mockGetAchievements).not.toHaveBeenCalled();
});

it("fetches again until the saved hike is counted", async () => {
  queryClient.setQueryData(achievementsQueryOptions.queryKey, badges(120));
  mockGetAchievements.mockResolvedValueOnce(badges(120)).mockResolvedValue(badges(126.5));

  await refetchToEnd();

  expect(mockGetAchievements).toHaveBeenCalledTimes(2);
  expect(queryClient.getQueryData(achievementsQueryOptions.queryKey)?.totalKm).toBe(126.5);
});

it("gives up after a few seconds when the total does not change", async () => {
  queryClient.setQueryData(achievementsQueryOptions.queryKey, badges(120));
  mockGetAchievements.mockResolvedValue(badges(120));

  await refetchToEnd();

  expect(mockGetAchievements).toHaveBeenCalledTimes(REFETCH_ATTEMPTS);
});
