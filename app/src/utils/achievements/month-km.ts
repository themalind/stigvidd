// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { MonthKm } from "@/data/types";

export interface MonthSummary {
  km: number;
  // keep-comment: null when this month is behind, which the page never mentions
  praise: { result: "more" | "equal"; than: "lastMonth" | "lastYear" } | null;
}

// keep-comment: months counted from year 0, so the month before January needs no special case
function monthNumber(year: number, month: number): number {
  return year * 12 + month - 1;
}

// keep-comment: compared with the same month last year once there is a year of walks, which is fair to the seasons
export function monthSummary(kmPerMonth: MonthKm[], now: Date): MonthSummary {
  const kmByMonth = new Map(kmPerMonth.map(({ year, month, km }) => [monthNumber(year, month), km]));
  const thisMonth = monthNumber(now.getFullYear(), now.getMonth() + 1);
  const km = kmByMonth.get(thisMonth) ?? 0;

  const than = Math.min(...kmByMonth.keys()) <= thisMonth - 12 ? "lastYear" : "lastMonth";
  const compared = kmByMonth.get(thisMonth - (than === "lastYear" ? 12 : 1)) ?? 0;

  if (km === 0 || km < compared) return { km, praise: null };
  return { km, praise: { result: km > compared ? "more" : "equal", than } };
}
