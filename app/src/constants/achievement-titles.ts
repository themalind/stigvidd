// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

export const TITLE_GROUPS = ["how", "places", "level"] as const;
type TitleGroup = (typeof TITLE_GROUPS)[number];

// keep-comment: by the server's title key: the name under "titles.names" in the locale files, and the group it is listed in
const TITLES = {
  "distance.total.1": { name: "beginner", group: "level" },
  "distance.total.50": { name: "pathTreader", group: "level" },
  "distance.total.250": { name: "pathFinder", group: "level" },
  "distance.total.1000": { name: "mileEater", group: "level" },
  "distance.total.2000": { name: "trailLegend", group: "level" },
  "distance.journey": { name: "volcanoWalker", group: "level" },
  "trails.distinct.1": { name: "trailCollector", group: "places" },
  "trails.regular.3": { name: "regular", group: "places" },
  "time.morning.1": { name: "earlyBird", group: "how" },
  "time.evening.1": { name: "eveningWalker", group: "how" },
  "time.night": { name: "nightOwl", group: "how" },
  "weeks.4": { name: "weeklyWalker", group: "how" },
  "seasons.all": { name: "allSeasons", group: "how" },
  "holiday.midsummer": { name: "midsummer", group: "how" },
  "holiday.christmas": { name: "christmas", group: "how" },
  "holiday.newyear": { name: "newYear", group: "how" },
  "oneshot.all": { name: "allRounder", group: "how" },
  "oneshot.hard.xlong": { name: "stubborn", group: "how" },
  "oneshot.extreme": { name: "enduring", group: "how" },
  "walks.published.1": { name: "guide", group: "places" },
  "walks.walkedbyothers.1": { name: "pathMaker", group: "places" },
  "walks.authors.5": { name: "explorer", group: "places" },
  "walks.local.3": { name: "localGuide", group: "places" },
} as const satisfies Record<string, { name: string; group: TitleGroup }>;

// keep-comment: every area's badge is a title of its own, named after the area
const AREA_TITLE = { name: "area", group: "places" } as const;

export type TitleTexts = (typeof TITLES)[keyof typeof TITLES] | typeof AREA_TITLE;

// keep-comment: null for a title newer than this version of the app
export function titleTexts(titleKey: string): TitleTexts | null {
  if (titleKey.startsWith("area.complete.")) return AREA_TITLE;
  return (TITLES as Partial<Record<string, TitleTexts>>)[titleKey] ?? null;
}
