// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { BADGE_FAMILIES, BadgeFamily, LadderFamily } from "@/constants/badge-families";
import { BadgeIconKey, isBadgeIconKey } from "@/constants/badge-icons";
import { Achievement, Season, SEASONS } from "@/data/types";

// keep-comment: locked badges the preview always leaves room for, so there is something to walk towards
const PREVIEW_UPCOMING = 2;

export type BadgeState = "unlocked" | "locked" | "secret";

export interface Badge extends Achievement {
  iconKey: BadgeIconKey;
  family: BadgeFamily;
  // keep-comment: 1 for a badge without levels
  level: number;
}

export interface BadgeLadder {
  family: LadderFamily;
  badges: Badge[];
}

export interface BadgeOverview {
  // keep-comment: without the challenges, which count their own boxes
  unlockedCount: number;
  total: number;
  challenges: Badge[];
  ladders: BadgeLadder[];
  // keep-comment: the badges about users' walks, which are in no other list; the ones without levels the closest first
  walks: { ladders: BadgeLadder[]; single: Badge[] };
  areas: {
    // keep-comment: with at least one trail completed: the whole ones first, newest first, and then the closest
    started: Badge[];
    untouched: Badge[];
  };
  // keep-comment: neither in a ladder, of an area nor secret; every unlocked one, newest first
  unlocked: Badge[];
  // keep-comment: as above, but locked: the next level of each family, the closest first
  upcoming: Badge[];
  secret: {
    unlockedCount: number;
    total: number;
    unlocked: Badge[];
    // keep-comment: every locked level, so the question marks are as many as are left to find
    upcoming: Badge[];
  };
}

// keep-comment: null for a badge newer than this version of the app
function toBadge(achievement: Achievement): Badge | null {
  const { key, iconKey } = achievement;
  const [, name = key, number] = /^(.+?)(?:\.(\d+))?$/.exec(key) ?? [];
  const family = BADGE_FAMILIES[name];
  if (!family || !isBadgeIconKey(iconKey)) return null;

  const hasLevel = number !== undefined && family.kind !== "area";
  return { ...achievement, iconKey, family, level: hasLevel ? Number(number) : 1 };
}

export function knownBadges(achievements: Achievement[]): Badge[] {
  return achievements.flatMap((achievement) => toBadge(achievement) ?? []);
}

export function isUnlocked(badge: Badge): boolean {
  return badge.unlockedAt !== null;
}

export function isHidden(badge: Badge): boolean {
  return badge.secret && !isUnlocked(badge);
}

export function badgeState(badge: Badge): BadgeState {
  if (isUnlocked(badge)) return "unlocked";
  return isHidden(badge) ? "secret" : "locked";
}

// keep-comment: 0 to 1; 1 once unlocked
export function progressShare(badge: Badge): number {
  if (isUnlocked(badge)) return 1;
  if (!badge.progress || badge.progress.target <= 0) return 0;
  return Math.min(1, badge.progress.current / badge.progress.target);
}

// keep-comment: null for a badge that takes no seasons, and while the server does not say which
export function walkedSeasons(badge: Badge): readonly Season[] | null {
  if (badge.family.text !== "seasonsAll" && badge.family.text !== "trailSeasons") return null;
  return isUnlocked(badge) ? SEASONS : (badge.progress?.seasons ?? null);
}

function mondayOf(date: Date): string {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate() - ((date.getDay() + 6) % 7));
  const twoDigits = (value: number) => String(value).padStart(2, "0");
  return `${monday.getFullYear()}-${twoDigits(monday.getMonth() + 1)}-${twoDigits(monday.getDate())}`;
}

// keep-comment: null for a badge that takes no weeks, once it is unlocked, and while the server does not say
export function isWeekCounted(badge: Badge, now: Date): boolean | null {
  if (badge.family.text !== "weeks" || badge.progress?.latestWeek === undefined) return null;
  return badge.progress.latestWeek === mondayOf(now);
}

function completedTrails(badge: Badge): number {
  return badge.area?.trails.filter((trail) => trail.completed).length ?? 0;
}

function isUntouchedArea(badge: Badge): boolean {
  return badge.family.kind === "area" && !isUnlocked(badge) && completedTrails(badge) === 0;
}

// keep-comment: the trails of an area that got new ones after its badge was unlocked; null when none is left to walk
export function grownArea(badge: Badge): { completed: number; total: number } | null {
  if (!badge.area || !isUnlocked(badge)) return null;
  const counts = { completed: completedTrails(badge), total: badge.area.trails.length };
  return counts.completed < counts.total ? counts : null;
}

function isChallenge({ family }: Badge): boolean {
  return family.kind === "box" || family.kind === "boxGrid";
}

function isOfWalks({ family }: Badge): boolean {
  return "ofWalks" in family && family.ofWalks === true;
}

export function badgeOverview(all: Badge[]): BadgeOverview {
  const badges = all.filter((b) => !isChallenge(b));
  const secret = badges.filter((b) => b.secret);
  const areas = badges.filter((b) => b.family.kind === "area");
  const walks = badges.filter(isOfWalks);
  const others = badges.filter((b) => !isOfWalks(b));
  const open = others.filter((b) => !b.secret && b.family.kind !== "ladder" && b.family.kind !== "area");

  return {
    unlockedCount: badges.filter(isUnlocked).length,
    total: badges.length,
    challenges: all.filter(isChallenge),
    ladders: ladders(others),
    walks: {
      ladders: ladders(walks),
      single: walks.filter((b) => b.family.kind !== "ladder").sort((a, b) => progressShare(b) - progressShare(a)),
    },
    areas: {
      started: [...newestFirst(areas.filter(isUnlocked)), ...nextLevels(areas.filter((b) => !isUntouchedArea(b)))],
      untouched: areas.filter(isUntouchedArea),
    },
    unlocked: newestFirst(open.filter(isUnlocked)),
    upcoming: nextLevels(open),
    secret: {
      unlockedCount: secret.filter(isUnlocked).length,
      total: secret.length,
      unlocked: newestFirst(secret.filter(isUnlocked)),
      upcoming: secret.filter(isHidden),
    },
  };
}

// keep-comment: the highest unlocked level of each family, newest first, and then the closest locked ones; never a locked secret, an untouched area or a challenge
export function previewBadges(all: Badge[], count: number): Badge[] {
  const badges = all.filter((b) => !isChallenge(b));
  const reached = newestFirst(families(badges).flatMap((levels) => levels.findLast(isUnlocked) ?? []));
  const upcoming = nextLevels(badges.filter((b) => !b.secret && !isUntouchedArea(b)));
  const upcomingShown = upcoming.slice(0, Math.max(PREVIEW_UPCOMING, count - reached.length));

  return [...reached.slice(0, count - upcomingShown.length), ...upcomingShown];
}

function ladders(badges: Badge[]): BadgeLadder[] {
  return families(badges).flatMap((levels) => {
    const family = levels[0]?.family;
    return family?.kind === "ladder" ? [{ family, badges: levels }] : [];
  });
}

// keep-comment: each family's badges, lowest level first; every area and every box is a family of its own
export function families(badges: Badge[]): Badge[][] {
  const byFamily = new Map<BadgeFamily | string, Badge[]>();
  for (const badge of badges) {
    const family = badge.family.kind === "area" ? badge.key : badge.family;
    byFamily.set(family, [...(byFamily.get(family) ?? []), badge]);
  }
  return [...byFamily.values()].map((levels) => levels.sort((a, b) => a.level - b.level));
}

function nextLevels(badges: Badge[]): Badge[] {
  return families(badges)
    .flatMap((levels) => levels.find((b) => !isUnlocked(b)) ?? [])
    .sort((a, b) => progressShare(b) - progressShare(a));
}

function newestFirst(unlocked: Badge[]): Badge[] {
  return [...unlocked].sort((a, b) => Date.parse(b.unlockedAt ?? "") - Date.parse(a.unlockedAt ?? ""));
}
