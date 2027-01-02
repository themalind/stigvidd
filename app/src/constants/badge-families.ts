// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

// keep-comment: text is the family's texts under "badges" in the locale files, unit what its progress is counted in
interface PlainFamily {
  kind: "plain";
  text: "distanceJourney" | "seasonsAll" | "walksAuthors" | "walksLocal";
  unit: "km" | "count";
  // keep-comment: shown among the badges about users' walks
  ofWalks?: true;
}

// keep-comment: has levels, shown together on one card instead of as one badge each
export interface LadderFamily {
  kind: "ladder";
  text:
    | "distanceTotal"
    | "distanceLongest"
    | "hikesCount"
    | "weeks"
    | "trailsDistinct"
    | "trailsRegular"
    | "areasVisited"
    | "walksDone"
    | "walksShared"
    | "walksPublished"
    | "walksWalkedByOthers";
  unit: "km" | "count";
  ofWalks?: true;
}

// keep-comment: one badge for each area, named after it
interface AreaFamily {
  kind: "area";
  text: "areaComplete";
  unit: "trails";
}

// keep-comment: has a hint to show while the badge is hidden
interface SecretFamily {
  kind: "secret";
  text:
    | "timeMorning"
    | "timeEvening"
    | "timeNight"
    | "holidayMidsummer"
    | "holidayChristmas"
    | "holidayNewyear"
    | "trailSeasons"
    | "walksFirstWalker";
  unit: "count";
}

// keep-comment: the rows and columns of the grid of trails walked in one go, by the names in the server's keys
export const BOX_LENGTHS = ["short", "mid", "long", "xlong", "xxlong", "extreme"] as const;
export const BOX_DIFFICULTIES = ["easy", "medium", "hard"] as const;
export type BoxLength = (typeof BOX_LENGTHS)[number];
export type BoxDifficulty = (typeof BOX_DIFFICULTIES)[number];

// keep-comment: one box in the grid, with a hint to show while it is hidden
export interface BoxFamily {
  kind: "box";
  text: "oneshotBox";
  unit: "boxes";
  difficulty: BoxDifficulty;
  length: BoxLength;
}

// keep-comment: for the whole grid
interface BoxGridFamily {
  kind: "boxGrid";
  text: "oneshotAll";
  unit: "boxes";
}

export type BadgeFamily = PlainFamily | LadderFamily | AreaFamily | SecretFamily | BoxFamily | BoxGridFamily;

const BOX_FAMILIES = Object.fromEntries(
  BOX_DIFFICULTIES.flatMap((difficulty) =>
    BOX_LENGTHS.map((length): [string, BoxFamily] => [
      `oneshot.${difficulty}.${length}`,
      { kind: "box", text: "oneshotBox", unit: "boxes", difficulty, length },
    ]),
  ),
);

// keep-comment: by the server's key without its last number: distance.total.100 is level 100 of distance.total, area.complete.17 is area 17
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
  "trails.distinct": { kind: "ladder", text: "trailsDistinct", unit: "count" },
  "trails.regular": { kind: "ladder", text: "trailsRegular", unit: "count" },
  "areas.visited": { kind: "ladder", text: "areasVisited", unit: "count" },
  "area.complete": { kind: "area", text: "areaComplete", unit: "trails" },
  "trail.seasons": { kind: "secret", text: "trailSeasons", unit: "count" },
  "walks.done": { kind: "ladder", text: "walksDone", unit: "count", ofWalks: true },
  "walks.shared": { kind: "ladder", text: "walksShared", unit: "count", ofWalks: true },
  "walks.published": { kind: "ladder", text: "walksPublished", unit: "count", ofWalks: true },
  "walks.walkedbyothers": { kind: "ladder", text: "walksWalkedByOthers", unit: "count", ofWalks: true },
  "walks.authors": { kind: "plain", text: "walksAuthors", unit: "count", ofWalks: true },
  "walks.local": { kind: "plain", text: "walksLocal", unit: "count", ofWalks: true },
  "walks.firstwalker": { kind: "secret", text: "walksFirstWalker", unit: "count" },
  "oneshot.all": { kind: "boxGrid", text: "oneshotAll", unit: "boxes" },
  ...BOX_FAMILIES,
};
