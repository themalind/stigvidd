// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

// keep-comment: text is the family's texts under "badges" in the locale files, unit what its progress is counted in
interface PlainFamily {
  kind: "plain";
  text: "distanceJourney" | "seasonsAll";
  unit: "km" | "count";
}

// keep-comment: has levels, shown together on one card instead of as one badge each
export interface LadderFamily {
  kind: "ladder";
  text: "distanceTotal" | "distanceLongest" | "hikesCount" | "weeks";
  unit: "km" | "count";
}

// keep-comment: has a hint to show while the badge is hidden
interface SecretFamily {
  kind: "secret";
  text: "timeMorning" | "timeEvening" | "timeNight" | "holidayMidsummer" | "holidayChristmas" | "holidayNewyear";
  unit: "count";
}

export type BadgeFamily = PlainFamily | LadderFamily | SecretFamily;

// keep-comment: by the server's key without its level: distance.total.100 is level 100 of distance.total
export const BADGE_FAMILIES: Partial<Record<string, BadgeFamily>> = {
  "distance.total": { kind: "ladder", text: "distanceTotal", unit: "km" },
  "distance.journey": { kind: "plain", text: "distanceJourney", unit: "km" },
  "distance.longest": { kind: "ladder", text: "distanceLongest", unit: "km" },
  "hikes.count": { kind: "ladder", text: "hikesCount", unit: "count" },
  "time.morning": { kind: "secret", text: "timeMorning", unit: "count" },
  "time.evening": { kind: "secret", text: "timeEvening", unit: "count" },
  "time.night": { kind: "secret", text: "timeNight", unit: "count" },
  weeks: { kind: "ladder", text: "weeks", unit: "count" },
  "seasons.all": { kind: "plain", text: "seasonsAll", unit: "count" },
  "holiday.midsummer": { kind: "secret", text: "holidayMidsummer", unit: "count" },
  "holiday.christmas": { kind: "secret", text: "holidayChristmas", unit: "count" },
  "holiday.newyear": { kind: "secret", text: "holidayNewyear", unit: "count" },
};
