// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import SectionPanel from "@/components/layout/section-panel";
import { BADGE_CATEGORY_COLORS, ON_BADGE_COLOR } from "@/constants/badge-icons";
import { BORDER_RADIUS } from "@/constants/constants";
import { useBadgeText } from "@/hooks/achievements/useBadgeText";
import { Badge, BadgeLadder, isUnlocked } from "@/utils/achievements/badges";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { Button, Text, useTheme } from "react-native-paper";
import BadgeProgressBar from "./badge-progress-bar";

interface Props {
  ladder: BadgeLadder;
}

// keep-comment: a km ladder: the unlocked levels and the next one, with the rest behind a button
export default function BadgeLadderCard({ ladder }: Props) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const { family, badges } = ladder;

  const unlocked = badges.filter(isUnlocked);
  const locked = badges.filter((badge) => !isUnlocked(badge));
  const next = locked[0];
  const more = locked.length - 1;

  return (
    <SectionPanel testID={`badge-ladder-${family.text}`} title={t(`badges.${family.text}.title`)} style={s.panel}>
      <View style={s.levels}>
        {unlocked.length > 0 && (
          <View
            accessible
            accessibilityLabel={t("badges.levelsDone", { levels: unlocked.map((badge) => badge.level).join(", ") })}
            style={s.levels}
          >
            {unlocked.map((badge) => (
              <Level key={badge.key} badge={badge} />
            ))}
          </View>
        )}
        {(expanded ? locked : locked.slice(0, 1)).map((badge) => (
          <Level key={badge.key} badge={badge} />
        ))}
      </View>
      {next ? <NextLevel badge={next} /> : <Text>{t("badges.allLevelsDone")}</Text>}
      {more > 0 && (
        <Button
          testID={`badge-ladder-${family.text}-more`}
          mode="text"
          compact
          icon={expanded ? "chevron-up" : "chevron-down"}
          accessibilityState={{ expanded }}
          onPress={() => setExpanded((value) => !value)}
          style={s.more}
        >
          {expanded ? t("badges.showFewerLevels") : t("badges.showMoreLevels", { count: more })}
        </Button>
      )}
    </SectionPanel>
  );
}

function Level({ badge }: { badge: Badge }) {
  const theme = useTheme();
  const colors = isUnlocked(badge)
    ? { tile: s.unlocked, text: ON_BADGE_COLOR }
    : { tile: { borderColor: theme.colors.outline }, text: theme.colors.onSurfaceVariant };

  return (
    <View testID={`badge-level-${badge.key}`} style={[s.level, colors.tile]}>
      <Text style={[s.levelText, { color: colors.text }]}>{badge.level}</Text>
    </View>
  );
}

function NextLevel({ badge }: { badge: Badge }) {
  const theme = useTheme();
  const { condition, progress } = useBadgeText(badge);

  return (
    <View style={s.next}>
      <BadgeProgressBar badge={badge} />
      <View style={s.nextText}>
        <Text style={[s.condition, { color: theme.colors.onSurfaceVariant }]}>{condition}</Text>
        <Text style={[s.small, { color: theme.colors.onSurfaceVariant }]}>{progress}</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  panel: {
    marginHorizontal: 0,
  },
  levels: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  level: {
    minWidth: 36,
    height: 28,
    paddingHorizontal: 6,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: BORDER_RADIUS,
    borderWidth: 1.5,
    borderStyle: "dashed",
  },
  unlocked: {
    backgroundColor: BADGE_CATEGORY_COLORS.distance,
    borderColor: BADGE_CATEGORY_COLORS.distance,
    borderStyle: "solid",
  },
  levelText: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
  },
  next: {
    gap: 6,
  },
  nextText: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  condition: {
    flex: 1,
    fontSize: 12,
  },
  small: {
    fontSize: 12,
  },
  more: {
    alignSelf: "flex-start",
    borderRadius: BORDER_RADIUS,
  },
});
