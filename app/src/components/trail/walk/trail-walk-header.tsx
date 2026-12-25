// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { BORDER_RADIUS } from "@/constants/constants";
import { formatWalkedKm } from "@/utils/format/format-distance";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { ProgressBar, Text, useTheme } from "react-native-paper";

interface Props {
  recording: boolean;
  // keep-comment: null until the trail and its progress have loaded
  percent: number | null;
  walkedMetres: number;
  leftMetres: number | null;
  time: string;
}

// keep-comment: a trail walk's state over the follow map: how much of the trail is covered, and the walk's distance and time
export default function TrailWalkHeader({ recording, percent, walkedMetres, leftMetres, time }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();

  return (
    <View testID="trail-walk-header" style={[s.card, { backgroundColor: theme.colors.surface }]}>
      <View style={s.row}>
        <Text style={[s.status, { color: theme.colors.primary }]}>
          {t(recording ? "walkTrail.statusRecording" : "walkTrail.statusPaused")}
        </Text>
        {percent !== null && (
          <Text style={[s.percent, { color: theme.colors.primary }]}>
            {t("walkTrail.percent", { percent: Math.floor(percent) })}
          </Text>
        )}
      </View>
      <ProgressBar
        progress={(percent ?? 0) / 100}
        color={theme.colors.primary}
        style={[s.bar, { backgroundColor: theme.colors.surfaceVariant }]}
      />
      <View style={s.row}>
        <Stat label={t("walkTrail.walkedLabel")} value={formatWalkedKm(walkedMetres)} />
        <Stat label={t("walkTrail.timeLabel")} value={time} />
        {leftMetres !== null && <Stat label={t("walkTrail.leftLabel")} value={formatWalkedKm(leftMetres)} />}
      </View>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const theme = useTheme();
  return (
    <View style={s.stat}>
      <Text style={s.value}>{value}</Text>
      <Text style={[s.label, { color: theme.colors.onSurfaceVariant }]}>{label}</Text>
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
  bar: {
    height: 6,
    borderRadius: BORDER_RADIUS,
  },
  stat: {
    flex: 1,
  },
  value: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
  },
  label: {
    fontSize: 12,
  },
});
