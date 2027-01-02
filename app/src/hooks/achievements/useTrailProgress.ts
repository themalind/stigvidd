// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { getSharedHikeProgress, getTrailProgress } from "@/api/achievements";
import { queryKeys } from "@/constants/query-keys";
import { WalkedRoute } from "@/data/types";
import { QueryClient, queryOptions, useQuery } from "@tanstack/react-query";
import { refetchUntilChanged } from "./refetch-until-changed";
import { useAchievementsEnabled } from "./useAchievementsEnabled";

export function trailProgressQueryOptions({ identifier, isSharedHike }: WalkedRoute) {
  return queryOptions({
    queryKey: queryKeys.achievements.trailProgress(identifier),
    queryFn: () => (isSharedHike ? getSharedHikeProgress(identifier) : getTrailProgress(identifier)),
  });
}

// keep-comment: "Gå leden" exists only for a signed-in user with achievements on; progressQuery stays idle otherwise
// keep-comment: undefined reads nothing
export function useTrailProgress(route: WalkedRoute | undefined) {
  const enabled = useAchievementsEnabled();
  const progressQuery = useQuery({
    ...trailProgressQueryOptions(route ?? { identifier: "" }),
    enabled: enabled && route !== undefined,
  });

  return { enabled, progressQuery };
}

// keep-comment: with nothing fetched before the walk there is nothing to compare with, so it fetches to the last attempt
export async function refetchTrailProgressAfterSave(queryClient: QueryClient, route: WalkedRoute): Promise<void> {
  await refetchUntilChanged(
    queryClient,
    trailProgressQueryOptions(route),
    (before, after) =>
      before !== undefined &&
      (after.coveragePercent !== before.coveragePercent || after.timesCompleted !== before.timesCompleted),
    "trail progress",
  );
  // keep-comment: the walk may have followed other trails too, and the server counts them before this one
  await queryClient.invalidateQueries({ queryKey: queryKeys.achievements.trails });
}
