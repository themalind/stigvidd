// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { Achievement, TrailProgress } from "@/data/types";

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

export function trailProgress(overrides: Partial<TrailProgress> = {}): TrailProgress {
  return { coveragePercent: 0, timesCompleted: 0, coveredParts: [], ...overrides };
}
