// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import BadgeIcon from "@/components/achievements/badge-icon";
import OwnTrail, { WALK_ARRIVES_MS } from "@/components/achievements/own-trail/own-trail";
import { ownTrailColors } from "@/components/achievements/own-trail/own-trail-colors";
import CelebrationDialog from "@/components/dialog/celebration-dialog";
import { useBadgeText } from "@/hooks/achievements/useBadgeText";
import { useCountUp } from "@/hooks/achievements/useCountUp";
import { Badge } from "@/utils/achievements/badges";
import { LevelClimb, levelClimb, milestoneWalk } from "@/utils/achievements/celebration";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { Text, useTheme } from "react-native-paper";
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from "react-native-reanimated";

const STEP_MS = 450;

interface Props {
  // keep-comment: the new levels of one family, lowest first; a badge without levels is one level
  gained: Badge[];
  all: Badge[];
  onDone: () => void;
  onOpenTrail: () => void;
  onOpenBadges: () => void;
}

// keep-comment: one badge, counted up through its new levels; a km milestone is walked to along the own trail
export default function LevelCelebration({ gained, all, onDone, onOpenTrail, onOpenBadges }: Props) {
  const { t } = useTranslation();
  const colors = ownTrailColors(useTheme());
  const climb = levelClimb(gained, all);
  const walk = milestoneWalk(gained, all);
  const lastIndex = climb.steps.length - 1;
  // keep-comment: along the trail, the last level comes as the dot arrives
  const index = useCountUp(climb.steps.length, walk && lastIndex > 0 ? WALK_ARRIVES_MS / lastIndex : STEP_MS);
  const shown = climb.steps[index];
  const arrived = index === lastIndex;

  if (!shown) return null;

  const titleOf = ({ isTop, isUpgrade }: LevelClimb) => {
    if (isTop) return t("celebration.topLevel");
    if (gained.length > 1) return t("celebration.levelsInOneWalk", { count: gained.length });
    return isUpgrade ? t("celebration.newLevel") : t("celebration.newBadge");
  };

  return (
    <CelebrationDialog
      testID="badge-celebration"
      title={titleOf(climb)}
      colors={colors}
      confetti={arrived ? (climb.isTop || gained.length > 1 ? "big" : "small") : null}
      seeMore={
        walk
          ? { label: t("celebration.seeTrail"), onPress: onOpenTrail }
          : { label: t("badges.seeAll"), onPress: onOpenBadges }
      }
      onDone={onDone}
    >
      {walk && (
        <View style={s.trail}>
          <OwnTrail variant="mini" totalKm={walk.totalKm} fromKm={walk.fromKm} achievements={all} />
        </View>
      )}
      <ShownBadge badge={shown} withIcon={!walk} color={colors.text} mutedColor={colors.muted} />
      {climb.next && <NextLevel badge={climb.next} color={colors.muted} />}
    </CelebrationDialog>
  );
}

interface ShownBadgeProps {
  badge: Badge;
  withIcon: boolean;
  color: string;
  mutedColor: string;
}

// keep-comment: the name jumps a little each time the count reaches a new level
function ShownBadge({ badge, withIcon, color, mutedColor }: ShownBadgeProps) {
  const { name, condition, label } = useBadgeText(badge);
  const scale = useSharedValue(1);

  useEffect(() => {
    scale.value = withSequence(withTiming(1.2, { duration: 120 }), withTiming(1, { duration: 180 }));
  }, [scale, badge.key]);

  const jump = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <>
      {withIcon && <BadgeIcon iconKey={badge.iconKey} label={label} size={96} />}
      <Animated.View style={jump}>
        <Text testID="celebration-name" style={[s.name, { color }]}>
          {name}
        </Text>
      </Animated.View>
      <Text style={[s.text, { color: mutedColor }]}>{condition}</Text>
    </>
  );
}

function NextLevel({ badge, color }: { badge: Badge; color: string }) {
  const { t } = useTranslation();
  const { name } = useBadgeText(badge);

  return (
    <Text testID="celebration-next" style={[s.text, { color }]}>
      {t("celebration.next", { name })}
    </Text>
  );
}

const s = StyleSheet.create({
  trail: {
    alignSelf: "stretch",
  },
  name: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 22,
    lineHeight: 28,
    textAlign: "center",
  },
  text: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
});
