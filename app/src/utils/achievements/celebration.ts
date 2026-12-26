// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { Badge, families, isHidden } from "./badges";
import { milestonesOf } from "./own-trail-layout";

// keep-comment: the badges to celebrate together: all that turning on gave, or else all that the earliest walk gave
export function nextCelebration(unseen: Badge[]): Badge[] {
  const backdated = unseen.filter((badge) => badge.backdated);
  if (backdated.length > 0) return backdated;
  // keep-comment: the badges of one walk are unlocked at the same moment
  return unseen.filter((badge) => badge.unlockedAt === unseen[0]?.unlockedAt);
}

export interface LevelClimb {
  // keep-comment: what to count through: the level before, when there is one, and then the gained ones
  steps: Badge[];
  isUpgrade: boolean;
  isTop: boolean;
  // keep-comment: null at the top, and when the next level is a secret the user has not chosen to see
  next: Badge | null;
}

// keep-comment: gained is one family's new levels, lowest first; all is every badge there is
export function levelClimb(gained: Badge[], all: Badge[]): LevelClimb {
  const first = gained[0];
  const last = gained.at(-1);
  if (!first || !last) return { steps: [], isUpgrade: false, isTop: false, next: null };

  const levels = families(all.filter((badge) => badge.family === first.family))[0] ?? [];
  const previous = levels.findLast((badge) => badge.level < first.level);
  const higher = levels.find((badge) => badge.level > last.level);

  return {
    steps: previous ? [previous, ...gained] : gained,
    isUpgrade: previous !== undefined,
    isTop: levels.length > 1 && higher === undefined,
    next: higher && !isHidden(higher) ? higher : null,
  };
}

export interface MilestoneWalk {
  fromKm: number;
  totalKm: number;
}

// keep-comment: the walk along the own trail that passes the gained milestones; null for badges that are no milestones
export function milestoneWalk(gained: Badge[], all: Badge[]): MilestoneWalk | null {
  const passed = milestonesOf(gained);
  const first = passed[0];
  const last = passed.at(-1);
  if (!first || !last) return null;

  const before = milestonesOf(all).findLast((milestone) => milestone.km < first.km);
  return { fromKm: before?.km ?? 0, totalKm: gained.at(-1)?.kmTotalAtUnlock ?? last.km };
}
