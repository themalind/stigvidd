// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { getAchievements } from "@/api/achievements";
import { Achievement, Achievements } from "@/data/types";
import { REFETCH_ATTEMPTS, REFETCH_DELAY_MS } from "@/hooks/achievements/refetch-until-changed";
import { achievementsQueryOptions, refetchAchievementsAfterSave } from "@/hooks/achievements/useAchievements";
import { achievement } from "@/test/fixtures/achievement";
import { QueryClient } from "@tanstack/react-query";

const mockGetAchievements = jest.mocked(getAchievements);

jest.mock("@/api/achievements");

function badges(totalKm: number, ...achievements: Achievement[]): Achievements {
  return { achievements, totalKm };
}

let queryClient: QueryClient;

async function refetchToEnd() {
  const done = refetchAchievementsAfterSave(queryClient);
  await jest.advanceTimersByTimeAsync(REFETCH_ATTEMPTS * REFETCH_DELAY_MS);
  await done;
}

beforeEach(() => {
  jest.useFakeTimers();
  queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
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

it("fetches again until a badge the new km reach is unlocked", async () => {
  const reached = achievement({ key: "distance.total.50", progress: { current: 51, target: 50 } });
  const unlocked = achievement({ key: "distance.total.50", unlockedAt: "2026-12-12T10:00:00Z" });
  queryClient.setQueryData(achievementsQueryOptions.queryKey, badges(48));
  mockGetAchievements.mockResolvedValueOnce(badges(51, reached)).mockResolvedValue(badges(51, unlocked));

  await refetchToEnd();

  expect(mockGetAchievements).toHaveBeenCalledTimes(2);
  expect(queryClient.getQueryData(achievementsQueryOptions.queryKey)?.achievements).toEqual([unlocked]);
});

it("gives up after a few seconds when the total does not change", async () => {
  queryClient.setQueryData(achievementsQueryOptions.queryKey, badges(120));
  mockGetAchievements.mockResolvedValue(badges(120));

  await refetchToEnd();

  expect(mockGetAchievements).toHaveBeenCalledTimes(REFETCH_ATTEMPTS);
});
