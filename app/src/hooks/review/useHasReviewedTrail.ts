// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { hasReviewedTrail } from "@/api/reviews";
import { stigviddUserAtom } from "@/atoms/user-atoms";
import { useAuth } from "@/components/auth/auth-provider";
import { REVIEWS_STALE_TIME } from "@/constants/cache";
import { queryKeys } from "@/constants/query-keys";
import { useQuery } from "@tanstack/react-query";
import { useAtomValue } from "jotai";

export function useHasReviewedTrail(trailIdentifier: string) {
  const { isAuthenticated } = useAuth();
  const { data: stigviddUser } = useAtomValue(stigviddUserAtom);

  return useQuery({
    // keep-comment: per user, so the next signed-in user does not inherit the answer
    queryKey: queryKeys.reviews.written(trailIdentifier, stigviddUser?.identifier),
    queryFn: () => hasReviewedTrail(trailIdentifier),
    enabled: isAuthenticated && !!stigviddUser?.identifier,
    staleTime: REVIEWS_STALE_TIME,
  });
}
