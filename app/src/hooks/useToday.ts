// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { subscribeToAppState } from "@/services/app-visibility";
import { startOfDay } from "@/utils/start-of-day";
import { useSyncExternalStore } from "react";

const today = () => startOfDay(new Date()).getTime();

// keep-comment: the start of the current day, read again on every render and when the app comes back into view
export function useToday(): Date {
  return new Date(useSyncExternalStore(subscribeToAppState, today));
}
