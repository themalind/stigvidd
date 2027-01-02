// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import BadgeIcon from "@/components/achievements/badge-icon";
import OwnTrail, { WALK_ARRIVES_MS } from "@/components/achievements/own-trail/own-trail";
import { bandTrailColors } from "@/components/achievements/own-trail/own-trail-colors";
import CelebrationDialog, { CelebrationName, CelebrationText } from "@/components/dialog/celebration-dialog";
import PictureBand from "@/components/dialog/picture-band";
import Heading from "@/components/layout/heading";
import { useBadgeText } from "@/hooks/achievements/useBadgeText";
import { useCountUp } from "@/hooks/achievements/useCountUp";
import { Badge } from "@/utils/achievements/badges";
import { LevelClimb, levelClimb, milestoneWalk } from "@/utils/achievements/celebration";
import { Title } from "@/utils/achievements/titles";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet } from "react-native";
import { useTheme } from "react-native-paper";
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from "react-native-reanimated";
import FirstTitle from "./first-title";

const STEP_MS = 450;

interface Props {
  // keep-comment: the new levels of one family, lowest first; a badge without levels is one level
  gained: Badge[];
  all: Badge[];
  firstTitle?: Title;
  onDone: () => void;
  onOpenTrail: () => void;
  onOpenBadges: () => void;
}

// keep-comment: one badge, counted up through its new levels; a km milestone is walked to along the own trail
export default function LevelCelebration({ gained, all, firstTitle, onDone, onOpenTrail, onOpenBadges }: Props) {
  const { t } = useTranslation();
  const trailColors = bandTrailColors(useTheme());
  const climb = levelClimb(gained, all);
  const walk = milestoneWalk(gained, all);
  const lastIndex = climb.steps.length - 1;
  // keep-comment: along the trail, the last level comes as the dot arrives
  const index = useCountUp(climb.steps.length, walk && lastIndex > 0 ? WALK_ARRIVES_MS / lastIndex : STEP_MS);
  const shown = climb.steps[index];
  const arrived = index === lastIndex;

  if (!shown) return null;

  const headingOf = ({ isTop, isUpgrade }: LevelClimb) => {
    if (isTop) return t("celebration.topLevel");
    if (gained.length > 1) return t("celebration.levelsInOneWalk", { count: gained.length });
    return isUpgrade ? t("celebration.newLevel") : t("celebration.newBadge");
  };

  return (
    <CelebrationDialog
      testID="badge-celebration"
      hero={
        <PictureBand testID="celebration-picture" style={s.picture}>
          {walk ? (
            <OwnTrail
              variant="mini"
              totalKm={walk.totalKm}
              fromKm={walk.fromKm}
              achievements={all}
              colors={trailColors}
            />
          ) : (
            <ShownIcon badge={shown} />
          )}
        </PictureBand>
      }
      confetti={arrived ? (climb.isTop || gained.length > 1 ? "big" : "small") : null}
      seeMore={
        walk
          ? { label: t("celebration.seeTrail"), onPress: onOpenTrail }
          : { label: t("badges.seeAll"), onPress: onOpenBadges }
      }
      onDone={onDone}
    >
      <Heading>{headingOf(climb)}</Heading>
      <ShownBadge badge={shown} />
      {firstTitle && <FirstTitle title={firstTitle} />}
      {climb.next && <NextLevel badge={climb.next} />}
    </CelebrationDialog>
  );
}

function ShownIcon({ badge }: { badge: Badge }) {
  const { label } = useBadgeText(badge);
  return <BadgeIcon iconKey={badge.iconKey} label={label} size={96} />;
}

// keep-comment: the name jumps a little each time the count reaches a new level
function ShownBadge({ badge }: { badge: Badge }) {
  const { name, condition } = useBadgeText(badge);
  const scale = useSharedValue(1);

  useEffect(() => {
    scale.set(withSequence(withTiming(1.2, { duration: 120 }), withTiming(1, { duration: 180 })));
  }, [scale, badge.key]);

  const jump = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  return (
    <>
      <Animated.View style={jump}>
        <CelebrationName testID="celebration-name">{name}</CelebrationName>
      </Animated.View>
      <CelebrationText>{condition}</CelebrationText>
    </>
  );
}

function NextLevel({ badge }: { badge: Badge }) {
  const { t } = useTranslation();
  const { name } = useBadgeText(badge);

  return <CelebrationText testID="celebration-next">{t("celebration.next", { name })}</CelebrationText>;
}

const s = StyleSheet.create({
  picture: {
    paddingVertical: 24,
    paddingHorizontal: 15,
  },
});
