// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { getUnseenAchievements } from "@/api/achievements";
import { queryKeys } from "@/constants/query-keys";
import { QueryClient, queryOptions } from "@tanstack/react-query";
import { refetchUntilChanged } from "./refetch-until-changed";

export const unseenBadgesQueryOptions = queryOptions({
  queryKey: queryKeys.achievements.unseen,
  queryFn: getUnseenAchievements,
});

// keep-comment: until there is a badge that was not there before, or no more is waited for
export async function refetchUnseenBadges(queryClient: QueryClient): Promise<void> {
  await refetchUntilChanged(
    queryClient,
    unseenBadgesQueryOptions,
    (before, after) => {
      const known = new Set(before?.achievements.map(({ key }) => key));
      return after.achievements.some(({ key }) => !known.has(key));
    },
    "unseen badges",
  );
  // keep-comment: new badges can have given the first title, which is in the settings; a fetch under way is left alone
  const { badges, settings } = queryKeys.achievements;
  await Promise.all(
    [badges, settings].map((queryKey) => queryClient.invalidateQueries({ queryKey }, { cancelRefetch: false })),
  );
}

// keep-comment: they have been fetched before only with achievements on, so a save with them off asks nothing
export async function refetchUnseenBadgesAfterSave(queryClient: QueryClient): Promise<void> {
  if (queryClient.getQueryData(unseenBadgesQueryOptions.queryKey) === undefined) return;
  await refetchUnseenBadges(queryClient);
}
