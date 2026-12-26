// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import BadgeIcon from "@/components/achievements/badge-icon";
import { ownTrailColors } from "@/components/achievements/own-trail/own-trail-colors";
import CelebrationDialog from "@/components/dialog/celebration-dialog";
import { useBadgeText } from "@/hooks/achievements/useBadgeText";
import { Badge, families } from "@/utils/achievements/badges";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { Text, useTheme } from "react-native-paper";

interface Props {
  badges: Badge[];
  // keep-comment: given for earlier walks when achievements were turned on, not for a walk just saved
  backdated: boolean;
  onDone: () => void;
  onOpenBadges: () => void;
}

// keep-comment: several badges at once, each family by its highest new level
export default function BadgesCelebration({ badges, backdated, onDone, onOpenBadges }: Props) {
  const { t } = useTranslation();
  const colors = ownTrailColors(useTheme());
  const count = badges.length;

  return (
    <CelebrationDialog
      testID="badge-celebration"
      title={backdated ? t("celebration.alreadyHad", { count }) : t("celebration.newBadges", { count })}
      colors={colors}
      confetti={backdated ? "small" : "big"}
      seeMore={{ label: t("badges.seeAll"), onPress: onOpenBadges }}
      onDone={onDone}
    >
      {backdated && <Text style={[s.text, { color: colors.muted }]}>{t("celebration.alreadyHadText")}</Text>}
      <View style={s.row}>
        {families(badges).map((levels) => {
          const highest = levels.at(-1);
          return (
            highest && (
              <Family
                key={highest.key}
                badge={highest}
                levelCount={levels.length}
                color={colors.text}
                mutedColor={colors.muted}
              />
            )
          );
        })}
      </View>
    </CelebrationDialog>
  );
}

interface FamilyProps {
  badge: Badge;
  levelCount: number;
  color: string;
  mutedColor: string;
}

function Family({ badge, levelCount, color, mutedColor }: FamilyProps) {
  const { t } = useTranslation();
  const { name, label } = useBadgeText(badge);

  return (
    <View testID={`celebration-${badge.key}`} style={s.family}>
      <BadgeIcon iconKey={badge.iconKey} label={label} />
      {/* keep-comment: Android ignores the soft hyphens in a long name unless hyphenation is on */}
      <Text android_hyphenationFrequency="normal" style={[s.name, { color }]}>
        {name}
      </Text>
      {levelCount > 1 && (
        <Text style={[s.levels, { color: mutedColor }]}>{t("celebration.levelCount", { count: levelCount })}</Text>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  text: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 14,
  },
  family: {
    width: 84,
    alignItems: "center",
    gap: 4,
  },
  name: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
    lineHeight: 16,
    textAlign: "center",
  },
  levels: {
    fontSize: 12,
    lineHeight: 16,
  },
});
