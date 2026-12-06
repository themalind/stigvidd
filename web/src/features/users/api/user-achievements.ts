// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  adminUserAchievementsRecalculateAchievements,
  getAdminUserAchievementsGetAchievementsQueryKey,
  getAdminUserAchievementsGetAchievementsSuspenseQueryOptions,
} from "@/api/generated/admin-user-achievements/admin-user-achievements";
import { adminUsersFindUsers } from "@/api/generated/admin-users/admin-users";

export const userAchievementsQueryOptions = (identifier: string) =>
  getAdminUserAchievementsGetAchievementsSuspenseQueryOptions(identifier);

// keep-comment: a mutation because the query, which may be an e-mail address, travels in a POST body
export function useFindUsers() {
  return useMutation({
    mutationFn: (query: string) => adminUsersFindUsers({ query }),
    meta: { errorMessage: "Could not look up the user." },
  });
}

export function useRecalculateAchievements() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (identifier: string) => adminUserAchievementsRecalculateAchievements(identifier),
    onSuccess: (achievements, identifier) => {
      queryClient.setQueryData(getAdminUserAchievementsGetAchievementsQueryKey(identifier), achievements);
    },
    meta: {
      successMessage: "Achievements recalculated. Anything added is marked backdated.",
      errorMessage: "Could not recalculate the achievements.",
    },
  });
}
