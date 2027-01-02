// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { BADGE_ICONS } from "@/constants/badge-icons";
import { useAchievements } from "@/hooks/achievements/useAchievements";
import { useAchievementsEnabled } from "@/hooks/achievements/useAchievementsEnabled";
import { useUnseenBadges } from "@/hooks/achievements/useUnseenBadges";
import { useHikeInProgress } from "@/hooks/hike/useHikeInProgress";
import { useRouteNavigation } from "@/hooks/useRouteNavigation";
import { track } from "@/services/analytics";
import { logger } from "@/services/logger";
import { openRouteBeneath } from "@/services/open-route-beneath";
import { Badge, families, knownBadges } from "@/utils/achievements/badges";
import { isBox } from "@/utils/achievements/box-grid";
import { nextCelebration } from "@/utils/achievements/celebration";
import BadgesCelebration from "./badges-celebration";
import BoxCelebration from "./box-celebration";
import LevelCelebration from "./level-celebration";

const ACHIEVEMENTS = "/(tabs)/(profile-stack)/achievements";
const ALL_BADGES = "/(tabs)/(profile-stack)/all-badges";

// keep-comment: celebrates new badges wherever in the app the user is; one dialog per walk, never one per badge
export default function BadgeCelebration() {
  const enabled = useAchievementsEnabled();
  // keep-comment: mounted only while signed in, so the next user starts with nothing marked as seen
  return enabled ? <UnseenBadges /> : null;
}

function UnseenBadges() {
  const { unseen, markSeen } = useUnseenBadges();
  const badges = nextCelebration(unseen);
  const first = badges[0];
  if (!first) return null;

  const done = () => {
    markSeen(badges);
    if (first.backdated) return;
    for (const [badge] of families(badges)) {
      if (badge) track("achievements.badge_unlocked", { category: BADGE_ICONS[badge.iconKey].category });
    }
  };

  return <Celebration key={first.key} badges={badges} backdated={first.backdated} onDone={done} />;
}

interface CelebrationProps {
  badges: Badge[];
  backdated: boolean;
  onDone: () => void;
}

function Celebration({ badges, backdated, onDone }: CelebrationProps) {
  const { achievementsQuery } = useAchievements();
  const inProgress = useHikeInProgress(true);
  const navigation = useRouteNavigation();

  // keep-comment: never in the middle of a walk; undefined is not known yet
  if (inProgress !== null || !achievementsQuery.data) return null;

  const open = (route: string, beneath?: string) => {
    onDone();
    openRouteBeneath(route, beneath, navigation, "Badge celebration route").catch((error: unknown) =>
      logger.error("Opening the badges from a celebration failed", { errorMessage: String(error) }),
    );
  };
  const openBadges = () => open(ALL_BADGES, ACHIEVEMENTS);
  const [gained = [], ...otherFamilies] = families(badges);

  if (backdated || otherFamilies.length > 0) {
    return <BadgesCelebration badges={badges} backdated={backdated} onDone={onDone} onOpenBadges={openBadges} />;
  }
  const all = knownBadges(achievementsQuery.data.achievements);
  const box = gained.find(isBox);
  if (box) return <BoxCelebration box={box} all={all} onDone={onDone} onOpenBadges={openBadges} />;

  return (
    <LevelCelebration
      gained={gained}
      all={all}
      onDone={onDone}
      onOpenTrail={() => open(ACHIEVEMENTS)}
      onOpenBadges={openBadges}
    />
  );
}
