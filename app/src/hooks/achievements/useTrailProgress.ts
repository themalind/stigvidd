// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { getTrailProgress } from "@/api/achievements";
import { queryKeys } from "@/constants/query-keys";
import { QueryClient, queryOptions, useQuery } from "@tanstack/react-query";
import { refetchUntilChanged } from "./refetch-until-changed";
import { useAchievementsEnabled } from "./useAchievementsEnabled";

export function trailProgressQueryOptions(trailIdentifier: string) {
  return queryOptions({
    queryKey: queryKeys.achievements.trailProgress(trailIdentifier),
    queryFn: () => getTrailProgress(trailIdentifier),
  });
}

// keep-comment: "Gå leden" exists only for a signed-in user with achievements on; progressQuery stays idle otherwise
export function useTrailProgress(trailIdentifier: string) {
  const enabled = useAchievementsEnabled();
  const progressQuery = useQuery({
    ...trailProgressQueryOptions(trailIdentifier),
    enabled: enabled && trailIdentifier.length > 0,
  });

  return { enabled, progressQuery };
}

export function refetchTrailProgressAfterSave(queryClient: QueryClient, trailIdentifier: string): Promise<void> {
  return refetchUntilChanged(
    queryClient,
    trailProgressQueryOptions(trailIdentifier),
    (before, after) =>
      before === undefined ||
      after.coveragePercent !== before.coveragePercent ||
      after.timesCompleted !== before.timesCompleted,
    "trail progress",
  );
}
