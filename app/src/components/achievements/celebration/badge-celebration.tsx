// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { BADGE_ICONS } from "@/constants/badge-icons";
import { useAchievements } from "@/hooks/achievements/useAchievements";
import { useAchievementSettings } from "@/hooks/achievements/useAchievementSettings";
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
import { gainedTitle, Title } from "@/utils/achievements/titles";
import { useState } from "react";
import BadgesCelebration from "./badges-celebration";
import BoxCelebration from "./box-celebration";
import LevelCelebration from "./level-celebration";
import TitleCelebration from "./title-celebration";

const ACHIEVEMENTS = "/(tabs)/(profile-stack)/achievements";
const ALL_BADGES = "/(tabs)/(profile-stack)/all-badges";

// keep-comment: celebrates new badges wherever in the app the user is; one dialog for a walk's badges, and then a question when they gave a new title
export default function BadgeCelebration() {
  const enabled = useAchievementsEnabled();
  // keep-comment: mounted only while signed in, so the next user starts with nothing marked as seen
  return enabled ? <UnseenBadges /> : null;
}

function UnseenBadges() {
  const { unseen, markSeen } = useUnseenBadges();
  const [offered, setOffered] = useState<Title | null>(null);
  if (offered) return <TitleCelebration title={offered} onDone={() => setOffered(null)} />;

  const badges = nextCelebration(unseen);
  const first = badges[0];
  if (!first) return null;

  const done = (newTitle: Title | null) => {
    setOffered(newTitle);
    markSeen(badges);
    if (first.backdated) return;
    for (const [badge] of families(badges)) {
      if (badge) track("achievements.badge_unlocked", { category: BADGE_ICONS[badge.iconKey].category });
    }
  };

  return <Celebration key={first.key} badges={badges} unseen={unseen} backdated={first.backdated} onDone={done} />;
}

interface CelebrationProps {
  badges: Badge[];
  unseen: Badge[];
  backdated: boolean;
  // keep-comment: with the new title to ask about, if any
  onDone: (newTitle: Title | null) => void;
}

function Celebration({ badges, unseen, backdated, onDone }: CelebrationProps) {
  const { achievementsQuery } = useAchievements();
  const { settingsQuery } = useAchievementSettings();
  const inProgress = useHikeInProgress(true);
  const navigation = useRouteNavigation();

  // keep-comment: never in the middle of a walk; undefined is not known yet
  if (inProgress !== null || !achievementsQuery.data) return null;

  const all = knownBadges(achievementsQuery.data.achievements);
  const gained = gainedTitle({ badges, unseen, all, selectedKey: settingsQuery.data?.selectedTitleKey ?? null });
  const firstTitle = gained?.isFirst ? gained.title : undefined;
  const done = () => onDone(gained && !gained.isFirst ? gained.title : null);

  const open = (route: string, beneath?: string) => {
    done();
    openRouteBeneath(route, beneath, navigation, "Badge celebration route").catch((error: unknown) =>
      logger.error("Opening the badges from a celebration failed", { errorMessage: String(error) }),
    );
  };
  const openBadges = () => open(ALL_BADGES, ACHIEVEMENTS);
  const [levels = [], ...otherFamilies] = families(badges);

  if (backdated || otherFamilies.length > 0) {
    return (
      <BadgesCelebration
        badges={badges}
        backdated={backdated}
        firstTitle={firstTitle}
        onDone={done}
        onOpenBadges={openBadges}
      />
    );
  }
  const box = levels.find(isBox);
  if (box) {
    return <BoxCelebration box={box} all={all} firstTitle={firstTitle} onDone={done} onOpenBadges={openBadges} />;
  }

  return (
    <LevelCelebration
      gained={levels}
      all={all}
      firstTitle={firstTitle}
      onDone={done}
      onOpenTrail={() => open(ACHIEVEMENTS)}
      onOpenBadges={openBadges}
    />
  );
}
