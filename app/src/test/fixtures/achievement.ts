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

export function locked(key: string, iconKey: string, current: number, target: number): Achievement {
  return achievement({ key, iconKey, progress: { current, target } });
}

// keep-comment: a secret badge as the server sends it before the user shows secrets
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
};

// keep-comment: what the server gives with achievements on
export function achievements(overrides: Partial<Achievements> = {}): Achievements {
  return { achievements: [], totalKm: 0, kmPerMonth: [], ...overrides };
}

export function trailProgress(overrides: Partial<TrailProgress> = {}): TrailProgress {
  return { coveragePercent: 0, timesCompleted: 0, coveredParts: [], ...overrides };
}
