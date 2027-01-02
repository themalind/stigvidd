// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { LatLng } from "./geo";

export interface AchievementSettings {
  enabled: boolean;
  // keep-comment: the titleKey of the title the user shows; null for none, missing from an older server
  selectedTitleKey?: string | null;
  // keep-comment: missing from an older server
  showTitleToFriends?: boolean;
}

// keep-comment: in the order the server counts them, from December
export const SEASONS = ["Winter", "Spring", "Summer", "Autumn"] as const;
export type Season = (typeof SEASONS)[number];

export interface AchievementProgress {
  current: number;
  target: number;
  // keep-comment: the seasons walked so far, for a badge that takes all four; missing from an older server
  seasons?: Season[] | null;
  // keep-comment: the Monday (yyyy-MM-dd) of the last week counted, for a badge that takes weeks; missing from an older server
  latestWeek?: string | null;
  // keep-comment: the names of the areas visited so far, for a badge that takes areas
  areas?: string[] | null;
}

export interface AchievementTrail {
  identifier: string;
  name: string;
  lengthKm: number;
  // keep-comment: counted towards the badge that lists the trail; for a box in the grid, that is walked in one hike
  completed: boolean;
}

export interface AchievementArea {
  name: string;
  trails: AchievementTrail[];
}

// keep-comment: a key and never a text; the app holds names, conditions and hints, and hides a key it does not know
export interface Achievement {
  key: string;
  iconKey: string;
  secret: boolean;
  // keep-comment: the title the badge gives, which several badges may share; missing from an older server
  titleKey?: string | null;
  unlockedAt: string | null;
  kmTotalAtUnlock: number | null;
  backdated: boolean;
  // keep-comment: null once unlocked, and for a locked secret badge
  progress: AchievementProgress | null;
  // keep-comment: the total km a distance milestone is reached at; null for every other badge
  targetKm: number | null;
  // keep-comment: the area and its trails as they are now, for the badge of a whole area, locked or unlocked
  area?: AchievementArea | null;
  // keep-comment: the trails that fill a box in the grid, the shortest first; null for every other badge, and for a locked secret one
  boxTrails?: AchievementTrail[] | null;
  // keep-comment: the hikes others have shared with the user, for a badge that takes them; null for every other badge
  sharedHikes?: AchievementTrail[] | null;
}

export interface MonthKm {
  year: number;
  // keep-comment: 1 to 12
  month: number;
  km: number;
}

export interface Achievements {
  achievements: Achievement[];
  // keep-comment: the counted km of every saved hike; 0 while achievements are off
  totalKm: number;
  // keep-comment: oldest first; a month without counted km is left out
  kmPerMonth: MonthKm[];
}

// keep-comment: the current lap of one trail; coveredParts are stretches of the trail itself, each at least two points
export interface TrailProgress {
  coveragePercent: number;
  timesCompleted: number;
  coveredParts: LatLng[][];
}
