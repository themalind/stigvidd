// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import ProgressBar from "@/components/display/progress-bar";
import { BORDER_RADIUS } from "@/constants/constants";
import { WalkedRoute } from "@/data/types";
import { walkedKind } from "@/utils/trail/walked-kind";
import { formatWalkedKm } from "@/utils/format/format-distance";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { Text, useTheme } from "react-native-paper";
import WalkStat from "./walk-stat";

interface Props {
  trail: WalkedRoute;
  recording: boolean;
  // keep-comment: null until the trail and its progress have loaded
  percent: number | null;
  // keep-comment: stopped at the trail's end, where a percent short of 100 for what GPS missed would only puzzle
  arrived: boolean;
  walkedMetres: number;
  leftMetres: number | null;
  time: string;
}

// keep-comment: a trail walk's state over the follow map: how much of the trail is covered, and the walk's distance and time
export default function TrailWalkHeader({ trail, recording, percent, arrived, walkedMetres, leftMetres, time }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();

  return (
    <View testID="trail-walk-header" style={[s.card, { backgroundColor: theme.colors.surface }]}>
      <View style={s.row}>
        <Text style={[s.status, { color: theme.colors.primary }]}>
          {t(recording ? "walkTrail.statusRecording" : "walkTrail.statusPaused", walkedKind(trail))}
        </Text>
        {(arrived || percent !== null) && (
          <Text style={[s.percent, { color: theme.colors.primary }]}>
            {arrived ? t("walkTrail.arrived") : t("walkTrail.percent", { percent: Math.floor(percent ?? 0) })}
          </Text>
        )}
      </View>
      <ProgressBar progress={arrived ? 1 : (percent ?? 0) / 100} />
      <View style={s.row}>
        <WalkStat label={t("walkTrail.walkedLabel")} value={formatWalkedKm(walkedMetres)} />
        <WalkStat label={t("walkTrail.timeLabel")} value={time} />
        {!arrived && leftMetres !== null && (
          <WalkStat label={t("walkTrail.leftLabel")} value={formatWalkedKm(leftMetres)} />
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    gap: 8,
    padding: 12,
    borderRadius: BORDER_RADIUS,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  status: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  percent: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 20,
  },
});
