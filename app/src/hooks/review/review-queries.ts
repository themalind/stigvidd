// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { queryKeys } from "@/constants/query-keys";
import { QueryClient } from "@tanstack/react-query";

// keep-comment: the trail carries the average rating, so it changes with any review
export function invalidateTrailReviews(queryClient: QueryClient, trailIdentifier: string) {
  void queryClient.invalidateQueries({ queryKey: queryKeys.trails.detail(trailIdentifier) });
  void queryClient.invalidateQueries({ queryKey: queryKeys.reviews.ofTrail(trailIdentifier) });
  void queryClient.invalidateQueries({ queryKey: queryKeys.reviews.writtenByAnyone(trailIdentifier) });
}
