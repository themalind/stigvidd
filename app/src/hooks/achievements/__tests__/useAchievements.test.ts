// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { getAchievements } from "@/api/achievements";
import { Achievement, Achievements } from "@/data/types";
import { REFETCH_ATTEMPTS } from "@/hooks/achievements/refetch-until-changed";
import {
  achievementsQueryOptions,
  refetchAchievementsAfterSave,
  refetchAchievementsAfterTrailWalk,
} from "@/hooks/achievements/useAchievements";
import { achievement, achievements } from "@/test/fixtures/achievement";
import { refetchToEnd } from "@/test/refetch";
import { QueryClient } from "@tanstack/react-query";

const mockGetAchievements = jest.mocked(getAchievements);

jest.mock("@/api/achievements");

function badges(totalKm: number, ...shown: Achievement[]): Achievements {
  return achievements({ achievements: shown, totalKm });
}

let queryClient: QueryClient;

function refetchBadges() {
  return refetchToEnd(() => refetchAchievementsAfterSave(queryClient));
}

beforeEach(() => {
  jest.useFakeTimers();
  queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
});

it("asks nothing when no badges are shown", async () => {
  await refetchBadges();

  expect(mockGetAchievements).not.toHaveBeenCalled();
});

it("fetches again until the saved hike is counted", async () => {
  queryClient.setQueryData(achievementsQueryOptions.queryKey, badges(120));
  mockGetAchievements.mockResolvedValueOnce(badges(120)).mockResolvedValue(badges(126.5));

  await refetchBadges();

  expect(mockGetAchievements).toHaveBeenCalledTimes(2);
  expect(queryClient.getQueryData(achievementsQueryOptions.queryKey)?.totalKm).toBe(126.5);
});

it("fetches again until a badge the new km reach is unlocked", async () => {
  const reached = achievement({ key: "distance.total.50", progress: { current: 51, target: 50 } });
  const unlocked = achievement({ key: "distance.total.50", unlockedAt: "2026-12-12T10:00:00Z" });
  queryClient.setQueryData(achievementsQueryOptions.queryKey, badges(48));
  mockGetAchievements.mockResolvedValueOnce(badges(51, reached)).mockResolvedValue(badges(51, unlocked));

  await refetchBadges();

  expect(mockGetAchievements).toHaveBeenCalledTimes(2);
  expect(queryClient.getQueryData(achievementsQueryOptions.queryKey)?.achievements).toEqual([unlocked]);
});

it("gives up after a few seconds when the total does not change", async () => {
  queryClient.setQueryData(achievementsQueryOptions.queryKey, badges(120));
  mockGetAchievements.mockResolvedValue(badges(120));

  await refetchBadges();

  expect(mockGetAchievements).toHaveBeenCalledTimes(REFETCH_ATTEMPTS);
});

describe("after a trail walk", () => {
  const firstTrail = (overrides: Partial<Achievement>) => achievement({ key: "trails.distinct.1", ...overrides });
  const before = firstTrail({ progress: { current: 0, target: 1 } });
  const reached = firstTrail({ progress: { current: 1, target: 1 } });
  const unlocked = firstTrail({ unlockedAt: "2026-12-12T10:00:00Z" });
  const shownBadges = () => queryClient.getQueryData(achievementsQueryOptions.queryKey)?.achievements;

  it("shows the km at once, and the trail's badge when the trail is counted", async () => {
    queryClient.setQueryData(achievementsQueryOptions.queryKey, badges(120, before));
    mockGetAchievements.mockResolvedValue(badges(126, before));
    let trailIsCounted: () => void = () => {};
    const trailFetched = new Promise<void>((resolve) => (trailIsCounted = resolve));

    const refetched = refetchAchievementsAfterTrailWalk(queryClient, trailFetched);
    await jest.advanceTimersByTimeAsync(0);
    expect(queryClient.getQueryData(achievementsQueryOptions.queryKey)?.totalKm).toBe(126);
    expect(mockGetAchievements).toHaveBeenCalledTimes(1);

    mockGetAchievements.mockResolvedValueOnce(badges(126, reached)).mockResolvedValue(badges(126, unlocked));
    trailIsCounted();
    await refetchToEnd(() => refetched);
    expect(shownBadges()).toEqual([unlocked]);
  });

  it("asks nothing when no badges are shown", async () => {
    await refetchToEnd(() => refetchAchievementsAfterTrailWalk(queryClient, Promise.resolve()));

    expect(mockGetAchievements).not.toHaveBeenCalled();
  });
});
