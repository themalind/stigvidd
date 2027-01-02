// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { getUnseenAchievements } from "@/api/achievements";
import { REFETCH_ATTEMPTS } from "@/hooks/achievements/refetch-until-changed";
import {
  refetchUnseenBadges,
  refetchUnseenBadgesAfterSave,
  unseenBadgesQueryOptions,
} from "@/hooks/achievements/unseen-badges";
import { achievements, unlocked } from "@/test/fixtures/achievement";
import { refetchToEnd } from "@/test/refetch";
import { QueryClient } from "@tanstack/react-query";

const mockGetUnseen = jest.mocked(getUnseenAchievements);

jest.mock("@/api/achievements");

const WEEKS = unlocked("weeks.4", "weeks");
const HIKES = unlocked("hikes.count.1", "hikes-count");
const NONE = achievements();
const BADGES = ["achievements", "badges"] as const;
const SETTINGS = ["achievements", "settings"] as const;

let queryClient: QueryClient;

beforeEach(() => {
  jest.useFakeTimers();
  queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
});

afterEach(() => {
  queryClient.clear();
});

it("waits for the first badges after turning on", async () => {
  mockGetUnseen.mockResolvedValueOnce(NONE).mockResolvedValue(achievements({ achievements: [HIKES] }));

  await refetchToEnd(() => refetchUnseenBadges(queryClient));

  expect(mockGetUnseen).toHaveBeenCalledTimes(2);
  expect(queryClient.getQueryData(unseenBadgesQueryOptions.queryKey)?.achievements).toEqual([HIKES]);
});

it("has the settings and the badges read again, since the first badges can have given a title", async () => {
  queryClient.setQueryData(BADGES, NONE);
  queryClient.setQueryData(SETTINGS, { enabled: true, selectedTitleKey: null });
  mockGetUnseen.mockResolvedValue(achievements({ achievements: [HIKES] }));

  await refetchToEnd(() => refetchUnseenBadges(queryClient));

  expect(queryClient.getQueryState(SETTINGS)?.isInvalidated).toBe(true);
  expect(queryClient.getQueryState(BADGES)?.isInvalidated).toBe(true);
});

it("sees a new badge after a save, though an earlier one has been marked as seen meanwhile", async () => {
  queryClient.setQueryData(unseenBadgesQueryOptions.queryKey, achievements({ achievements: [HIKES] }));
  mockGetUnseen.mockResolvedValueOnce(NONE).mockResolvedValue(achievements({ achievements: [WEEKS] }));

  await refetchToEnd(() => refetchUnseenBadgesAfterSave(queryClient));

  expect(mockGetUnseen).toHaveBeenCalledTimes(2);
});

it("gives up after a few seconds when the walk gave no badge", async () => {
  queryClient.setQueryData(unseenBadgesQueryOptions.queryKey, NONE);
  mockGetUnseen.mockResolvedValue(NONE);

  await refetchToEnd(() => refetchUnseenBadgesAfterSave(queryClient));

  expect(mockGetUnseen).toHaveBeenCalledTimes(REFETCH_ATTEMPTS);
});

it("asks nothing after a save with achievements off", async () => {
  await refetchToEnd(() => refetchUnseenBadgesAfterSave(queryClient));

  expect(mockGetUnseen).not.toHaveBeenCalled();
});
