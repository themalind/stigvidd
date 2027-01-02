// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { titleTexts, TitleTexts } from "@/constants/achievement-titles";
import { Achievement } from "@/data/types";
import { Badge, isUnlocked, knownBadges } from "@/utils/achievements/badges";

export type Title = TitleTexts & {
  key: string;
  // keep-comment: the badge that gave it, the first one when several give the same title
  badge: Badge;
  areaName: string | null;
};

// keep-comment: the titles the user can choose, each once
export function unlockedTitles(achievements: Achievement[]): Title[] {
  return titlesOf(knownBadges(achievements));
}

interface Celebrated {
  badges: Badge[];
  // keep-comment: these badges and those still waiting to be celebrated
  unseen: Badge[];
  all: Badge[];
  selectedKey: string | null;
}

// keep-comment: the title to celebrate with the badges: the first ever, which the server chose by itself, or one to ask about
export function gainedTitle({ badges, unseen, all, selectedKey }: Celebrated) {
  const unseenKeys = new Set(unseen.map(({ key }) => key));
  const earlier = titlesOf(all.filter(({ key }) => !unseenKeys.has(key)));
  const gained = titlesOf(badges).filter(({ key }) => !earlier.some((title) => title.key === key));
  const [first, ...others] = gained;
  if (!first) return null;

  const shown = gained.find(({ key }) => key === selectedKey);
  if (shown) return earlier.length === 0 ? { title: shown, isFirst: true } : null;

  // keep-comment: the longest distance is the highest
  const kmOf = ({ badge }: Title) => badge.targetKm ?? 0;
  const highest = others.reduce((best, other) => (kmOf(other) > kmOf(best) ? other : best), first);
  return { title: highest, isFirst: false };
}

function titlesOf(badges: Badge[]): Title[] {
  const titles = new Map<string, Title>();
  for (const badge of badges) {
    const texts = badge.titleKey && isUnlocked(badge) ? titleTexts(badge.titleKey) : null;
    if (texts && badge.titleKey && !titles.has(badge.titleKey)) {
      titles.set(badge.titleKey, { ...texts, key: badge.titleKey, badge, areaName: badge.area?.name ?? null });
    }
  }
  return [...titles.values()];
}
