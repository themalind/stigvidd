// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { Achievement } from "@/data/types";

export const MOUNTAINS_FROM_KM = 500;

// keep-comment: where along the drawn trail the scenery stands
const SCENERY_AT = [0.06, 0.2, 0.36, 0.52, 0.68, 0.84];

export interface Milestone {
  key: string;
  km: number;
  // keep-comment: the long journey's own post after the last km level
  journey: boolean;
}

export interface TrailFlag {
  key: string;
  iconKey: string;
  km: number;
}

export interface TrailStop {
  milestone: Milestone;
  // keep-comment: 0 at the start of the drawn trail, 1 at its end
  at: number;
}

export interface Scenery {
  at: number;
  kind: "tree" | "mountain";
}

export interface OwnTrailLayout {
  stops: TrailStop[];
  flags: (TrailFlag & { at: number })[];
  scenery: Scenery[];
  next: Milestone | null;
  at: (km: number) => number;
}

export interface OwnTrailWindow {
  // keep-comment: how many reached milestones and how many ahead the trail shows, when there are that many
  behind: number;
  ahead: number;
}

export function milestonesOf(achievements: Achievement[]): Milestone[] {
  return achievements
    .flatMap((a) =>
      a.targetKm === null ? [] : [{ key: a.key, km: a.targetKm, journey: a.iconKey === "distance-journey" }],
    )
    .sort((a, b) => a.km - b.km);
}

// keep-comment: the first milestone not reached yet; null once the journey is done
export function nextMilestone(totalKm: number, milestones: Milestone[]): Milestone | null {
  return milestones.find((m) => m.km > totalKm) ?? null;
}

// keep-comment: every other unlocked badge, at the total it was reached at
export function flagsOf(achievements: Achievement[]): TrailFlag[] {
  return achievements.flatMap((a) =>
    a.targetKm === null && a.unlockedAt !== null && a.kmTotalAtUnlock !== null
      ? [{ key: a.key, iconKey: a.iconKey, km: a.kmTotalAtUnlock }]
      : [],
  );
}

// keep-comment: milestones are evenly spaced, so a far one is no further away on screen than a near one
export function ownTrailLayout(
  totalKm: number,
  milestones: Milestone[],
  flags: TrailFlag[],
  { behind, ahead }: OwnTrailWindow,
): OwnTrailLayout {
  const reached = milestones.filter((m) => m.km <= totalKm).length;
  const size = behind + ahead;
  const start = Math.max(0, Math.min(reached - behind, milestones.length - size));
  const shown = milestones.slice(start, start + size);

  const anchors = [start > 0 ? (milestones[start - 1]?.km ?? 0) : 0, ...shown.map((m) => m.km)];
  const last = anchors.at(-1) ?? 0;
  if (reached === milestones.length && totalKm > last) anchors.push(totalKm);

  const at = (km: number) => positionOf(km, anchors);
  const kmAt = (position: number) => kmOf(position, anchors);
  const first = anchors[0] ?? 0;
  const end = anchors.at(-1) ?? 0;

  return {
    stops: shown.map((milestone) => ({ milestone, at: at(milestone.km) })),
    flags: flags.filter((f) => f.km >= first && f.km <= end).map((f) => ({ ...f, at: at(f.km) })),
    scenery: SCENERY_AT.map((position) => ({
      at: position,
      kind: kmAt(position) >= MOUNTAINS_FROM_KM ? "mountain" : "tree",
    })),
    next: nextMilestone(totalKm, milestones),
    at,
  };
}

function positionOf(km: number, anchors: number[]): number {
  const segments = anchors.length - 1;
  if (segments < 1) return 0;
  for (let i = 0; i < segments; i++) {
    const from = anchors[i] ?? 0;
    const to = anchors[i + 1] ?? from;
    if (km <= to) {
      const within = to > from ? Math.max(0, km - from) / (to - from) : 1;
      return (i + within) / segments;
    }
  }
  return 1;
}

function kmOf(position: number, anchors: number[]): number {
  const segments = anchors.length - 1;
  if (segments < 1) return anchors[0] ?? 0;
  const scaled = Math.min(Math.max(position, 0), 1) * segments;
  const i = Math.min(Math.floor(scaled), segments - 1);
  const from = anchors[i] ?? 0;
  const to = anchors[i + 1] ?? from;
  return from + (to - from) * (scaled - i);
}
