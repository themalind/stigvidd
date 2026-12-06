// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { Achievements } from "@/data/types";
import { milestonesOf, nextMilestone } from "@/utils/achievements/own-trail-layout";
import { formatDistanceKm } from "@/utils/format/format-distance";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import { OwnTrailColors } from "./own-trail-colors";

interface Props {
  achievements: Achievements;
  colors: OwnTrailColors;
  // keep-comment: the page says how far to the next, the card names the milestone
  variant: "full" | "mini";
}

// keep-comment: the total km and how far it is to the next milestone
export default function OwnTrailSummary({ achievements, colors, variant }: Props) {
  const { t } = useTranslation();
  const { totalKm } = achievements;
  const next = nextMilestone(totalKm, milestonesOf(achievements.achievements));

  const toNext = !next
    ? t("achievements.allMilestones")
    : variant === "full"
      ? t("achievements.leftToNext", { distance: formatDistanceKm(next.km - totalKm) })
      : t("achievements.leftToMilestone", { distance: formatDistanceKm(next.km - totalKm), next: next.km });

  if (variant === "mini") {
    return (
      <View style={s.row}>
        <Text testID="own-trail-total" style={[s.miniTotal, { color: colors.text }]}>
          {formatDistanceKm(totalKm)}
        </Text>
        <Text style={[s.small, { color: colors.muted }]}>{toNext}</Text>
      </View>
    );
  }

  return (
    <View style={s.row}>
      <Text testID="own-trail-total" style={[s.fullTotal, { color: colors.text }]}>
        {Math.floor(totalKm)}
      </Text>
      <Text style={[s.text, { color: colors.muted }]}>
        {t("achievements.kmWalked")} · {toNext}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "baseline",
    flexWrap: "wrap",
    columnGap: 8,
  },
  fullTotal: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 44,
    lineHeight: 48,
  },
  miniTotal: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 24,
    lineHeight: 30,
  },
  text: {
    fontSize: 15,
  },
  small: {
    fontSize: 12,
  },
});
