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
};

// keep-comment: the titles the user can choose, each once
export function unlockedTitles(achievements: Achievement[]): Title[] {
  const titles = new Map<string, Title>();
  for (const badge of knownBadges(achievements)) {
    const texts = badge.titleKey && isUnlocked(badge) ? titleTexts(badge.titleKey) : null;
    if (texts && badge.titleKey && !titles.has(badge.titleKey)) {
      titles.set(badge.titleKey, { ...texts, key: badge.titleKey, badge });
    }
  }
  return [...titles.values()];
}
