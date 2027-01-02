// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { Achievement, Achievements, TrailProgress } from "@/data/types";

export function achievement(overrides: Partial<Achievement> = {}): Achievement {
  return {
    key: "x",
    iconKey: "x",
    secret: false,
    unlockedAt: null,
    kmTotalAtUnlock: null,
    backdated: false,
    progress: null,
    targetKm: null,
    ...overrides,
  };
}

// keep-comment: a km milestone of the own trail
export function milestone(km: number): Achievement {
  return achievement({ key: `distance.total.${km}`, iconKey: "distance-total", targetKm: km });
}

export const MILESTONE_KM = [1, 5, 10, 25, 50, 75, 100, 150, 250, 500, 750, 1000, 1500, 2000];

export const LONG_JOURNEY = achievement({ key: "distance.journey", iconKey: "distance-journey", targetKm: 2863 });

export function unlocked(key: string, iconKey: string, unlockedAt = "2026-12-05T10:00:00Z"): Achievement {
  return achievement({ key, iconKey, unlockedAt });
}

// keep-comment: an unlocked badge that gives a title, its own unless several badges share one
export function titled(key: string, iconKey: string, titleKey = key): Achievement {
  return { ...unlocked(key, iconKey), titleKey };
}

export function locked(key: string, iconKey: string, current: number, target: number): Achievement {
  return achievement({ key, iconKey, progress: { current, target } });
}

// keep-comment: a whole area's badge; trails gives each trail's name and whether it is completed
export function areaBadge(id: number, name: string, trails: Record<string, boolean>, unlockedAt?: string): Achievement {
  const areaTrails = Object.entries(trails).map(([trail, completed]) => ({
    identifier: `id-${trail}`,
    name: trail,
    lengthKm: 3,
    completed,
  }));
  const current = areaTrails.filter((trail) => trail.completed).length;
  return achievement({
    key: `area.complete.${id}`,
    iconKey: "area-complete",
    unlockedAt: unlockedAt ?? null,
    progress: unlockedAt ? null : { current, target: areaTrails.length },
    area: { name, trails: areaTrails },
  });
}

// keep-comment: a box in the grid, such as "medium.long"; trails gives each trail's name and length, and a filled one has walked the first
export function boxBadge(name: string, trails: Record<string, number>, unlockedAt?: string): Achievement {
  return achievement({
    key: `oneshot.${name}`,
    iconKey: "oneshot",
    unlockedAt: unlockedAt ?? null,
    progress: unlockedAt ? null : { current: 0, target: 1 },
    boxTrails: Object.entries(trails).map(([trail, lengthKm], index) => ({
      identifier: `id-${trail}`,
      name: trail,
      lengthKm,
      completed: unlockedAt !== undefined && index === 0,
    })),
  });
}

// keep-comment: "I kompisens fotspår", locked; hikes gives each shared hike's name and whether it is walked
export function sharedHikesBadge(level: number, hikes: Record<string, boolean>): Achievement {
  return achievement({
    key: `walks.shared.${level}`,
    iconKey: "walks-shared",
    progress: { current: Object.values(hikes).filter(Boolean).length, target: level },
    sharedHikes: Object.entries(hikes).map(([name, completed]) => ({
      identifier: `id-${name}`,
      name,
      lengthKm: 2.5,
      completed,
    })),
  });
}

// keep-comment: a locked secret badge as the server sends it, without its progress
export function hiddenSecret(key: string, iconKey: string): Achievement {
  return achievement({ key, iconKey, secret: true });
}

// keep-comment: every badge in the server's AchievementCatalog, by icon key
export const SERVER_CATALOG: Record<string, string[]> = {
  "distance-total": MILESTONE_KM.map((km) => `distance.total.${km}`),
  "distance-journey": ["distance.journey"],
  "distance-longest": [1, 2, 3, 5, 7, 10, 15, 20, 25, 30, 40].map((km) => `distance.longest.${km}`),
  "hikes-count": [1, 5, 10, 25, 50, 100, 250, 500].map((count) => `hikes.count.${count}`),
  "time-morning": ["time.morning.1", "time.morning.10"],
  "time-evening": ["time.evening.1", "time.evening.10"],
  "time-night": ["time.night"],
  weeks: [4, 10, 26, 52].map((count) => `weeks.${count}`),
  "seasons-all": ["seasons.all"],
  "holiday-midsummer": ["holiday.midsummer"],
  "holiday-christmas": ["holiday.christmas"],
  "holiday-newyear": ["holiday.newyear"],
  "trails-distinct": [1, 3, 5, 10, 25, 50, 100].map((count) => `trails.distinct.${count}`),
  "trails-regular": [3, 10, 25].map((count) => `trails.regular.${count}`),
  "areas-visited": [3, 5, 10, 20].map((count) => `areas.visited.${count}`),
  "trail-seasons": ["trail.seasons"],
  "area-complete": ["area.complete.17"],
  "walks-done": [1, 3, 10].map((count) => `walks.done.${count}`),
  "walks-shared": [1, 3, 10].map((count) => `walks.shared.${count}`),
  "walks-published": [1, 3, 10].map((count) => `walks.published.${count}`),
  "walks-walkedbyothers": [1, 10, 20, 30, 50, 100].map((count) => `walks.walkedbyothers.${count}`),
  "walks-authors": ["walks.authors.5"],
  "walks-local": ["walks.local.3"],
  "walks-firstwalker": ["walks.firstwalker"],
  oneshot: ["easy", "medium", "hard"].flatMap((difficulty) =>
    ["short", "mid", "long", "xlong", "xxlong", "extreme"].map((length) => `oneshot.${difficulty}.${length}`),
  ),
  "state-complete": ["oneshot.all"],
};

// keep-comment: what the server gives with achievements on
export function achievements(overrides: Partial<Achievements> = {}): Achievements {
  return { achievements: [], totalKm: 0, kmPerMonth: [], ...overrides };
}

export function trailProgress(overrides: Partial<TrailProgress> = {}): TrailProgress {
  return { coveragePercent: 0, timesCompleted: 0, coveredParts: [], ...overrides };
}
