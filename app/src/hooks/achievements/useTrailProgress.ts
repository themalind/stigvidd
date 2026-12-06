// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { getTrailProgress } from "@/api/achievements";
import { useAuth } from "@/components/auth/auth-provider";
import { logger } from "@/services/logger";
import { QueryClient, queryOptions, useQuery } from "@tanstack/react-query";
import { achievementSettingsQueryOptions } from "./useAchievementSettings";

// keep-comment: about five seconds; past that a walk that added nothing new is no longer waited for
export const TRAIL_PROGRESS_REFETCH_ATTEMPTS = 5;
export const TRAIL_PROGRESS_REFETCH_DELAY_MS = 1000;

export function trailProgressQueryOptions(trailIdentifier: string) {
  return queryOptions({
    queryKey: ["achievements", "trails", trailIdentifier, "progress"] as const,
    queryFn: () => getTrailProgress(trailIdentifier),
  });
}

// keep-comment: "Gå leden" exists only for a signed-in user with achievements on; progressQuery stays idle otherwise
export function useTrailProgress(trailIdentifier: string) {
  const { isAuthenticated } = useAuth();
  const settingsQuery = useQuery({ ...achievementSettingsQueryOptions, enabled: isAuthenticated });
  const enabled = isAuthenticated && settingsQuery.data?.enabled === true;

  const progressQuery = useQuery({
    ...trailProgressQueryOptions(trailIdentifier),
    enabled: enabled && trailIdentifier.length > 0,
  });

  return { enabled, progressQuery };
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// keep-comment: the server adds a saved walk in a domain event just after the save, so one fetch can come too early
export async function refetchTrailProgressAfterSave(queryClient: QueryClient, trailIdentifier: string): Promise<void> {
  const options = trailProgressQueryOptions(trailIdentifier);
  const before = queryClient.getQueryData(options.queryKey);
  try {
    for (let attempt = 0; attempt < TRAIL_PROGRESS_REFETCH_ATTEMPTS; attempt++) {
      if (attempt > 0) await delay(TRAIL_PROGRESS_REFETCH_DELAY_MS);
      const after = await queryClient.query({ ...options, staleTime: 0 });
      const changed =
        before === undefined ||
        after.coveragePercent !== before.coveragePercent ||
        after.timesCompleted !== before.timesCompleted;
      if (changed) return;
    }
  } catch (error) {
    logger.warn("Refetching trail progress after a save failed", { errorMessage: String(error) });
  }
}
