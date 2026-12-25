// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { getAchievements } from "@/api/achievements";
import { useAuth } from "@/components/auth/auth-provider";
import { queryKeys } from "@/constants/query-keys";
import { Achievement } from "@/data/types";
import { QueryClient, queryOptions, useQuery } from "@tanstack/react-query";
import { refetchUntilChanged } from "./refetch-until-changed";
import { achievementSettingsQueryOptions } from "./useAchievementSettings";

export const achievementsQueryOptions = queryOptions({
  queryKey: queryKeys.achievements.badges,
  queryFn: getAchievements,
});

// keep-comment: achievementsQuery stays idle unless a signed-in user has achievements on
export function useAchievements() {
  const { isAuthenticated } = useAuth();
  const settingsQuery = useQuery({ ...achievementSettingsQueryOptions, enabled: isAuthenticated });
  const enabled = isAuthenticated && settingsQuery.data?.enabled === true;
  const achievementsQuery = useQuery({ ...achievementsQueryOptions, enabled });

  return { enabled, achievementsQuery };
}

// keep-comment: only when the badges are already shown, so a save with achievements off asks nothing
export async function refetchAchievementsAfterSave(queryClient: QueryClient): Promise<void> {
  if (queryClient.getQueryData(achievementsQueryOptions.queryKey) === undefined) return;
  await refetchUntilChanged(
    queryClient,
    achievementsQueryOptions,
    (before, after) => after.totalKm !== before.totalKm && !after.achievements.some(isWaitingToUnlock),
    "achievements",
  );
}

// keep-comment: the km are saved with the hike, the badges they reach a moment later
function isWaitingToUnlock({ unlockedAt, progress }: Achievement): boolean {
  return unlockedAt === null && progress !== null && progress.current >= progress.target;
}
