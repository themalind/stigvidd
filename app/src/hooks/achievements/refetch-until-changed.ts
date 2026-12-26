// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { logger } from "@/services/logger";
import { QueryClient, QueryExecuteOptions, QueryKey } from "@tanstack/react-query";

// keep-comment: about five seconds; past that a save that changed nothing is no longer waited for
export const REFETCH_ATTEMPTS = 5;
export const REFETCH_DELAY_MS = 1000;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// keep-comment: the server counts a saved hike in a domain event just after the save, so one fetch can come too early
export async function refetchUntilChanged<T, TKey extends QueryKey>(
  queryClient: QueryClient,
  options: QueryExecuteOptions<T, Error, T, T, TKey>,
  // keep-comment: before is undefined when nothing was fetched yet
  changed: (before: T | undefined, after: T) => boolean,
  what: string,
): Promise<void> {
  const before = queryClient.getQueryData<T>(options.queryKey);
  try {
    for (let attempt = 0; attempt < REFETCH_ATTEMPTS; attempt++) {
      if (attempt > 0) await delay(REFETCH_DELAY_MS);
      const after = await queryClient.query({ ...options, staleTime: 0 });
      if (changed(before, after)) return;
    }
  } catch (error) {
    logger.warn(`Refetching ${what} failed`, { errorMessage: String(error) });
  }
}
