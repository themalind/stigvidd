// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { REFETCH_ATTEMPTS, REFETCH_DELAY_MS } from "@/hooks/achievements/refetch-until-changed";

// keep-comment: runs a refetch after a save through every attempt it may make; needs jest's fake timers
export async function refetchToEnd(refetch: () => Promise<void>) {
  const done = refetch();
  await jest.advanceTimersByTimeAsync(REFETCH_ATTEMPTS * REFETCH_DELAY_MS);
  await done;
}
