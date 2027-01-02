// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { LatLng, WalkedTrail } from "@/data/types";
import { HikeStatus } from "@/hooks/hike/useHikeInProgress";
import { useOpenWalkedTrail } from "@/hooks/hike/useOpenWalkedTrail";
import { useTrailWalkCoverage } from "@/hooks/trail/useTrailWalkCoverage";
import { formatWalkedKm } from "@/utils/format/format-distance";
import { walkedKind } from "@/utils/trail/walked-kind";
import { MaterialIcons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet } from "react-native";
import { Text, useTheme } from "react-native-paper";

const ICONS = { recording: "directions-walk", paused: "pause", ended: "flag" } as const;
const LABELS = { paused: "walkTrail.barPaused", ended: "walkTrail.barEnded" } as const;

type Props = {
  trail: WalkedTrail;
  status: HikeStatus;
  distance: number;
  walk: LatLng[][];
};

// keep-comment: the recording bar while a trail is walked: its name, the distance and how much of it is covered; opens its follow screen
export default function TrailWalkBar({ trail, status, distance, walk }: Props) {
  const theme = useTheme();
  const { t } = useTranslation();
  const openWalkedTrail = useOpenWalkedTrail();
  const coverage = useTrailWalkCoverage(trail, walk);
  const color = theme.colors.onPrimaryContainer;

  return (
    <Pressable
      testID="trail-walk-bar"
      accessibilityRole="button"
      accessibilityLabel={t("walkTrail.barOpenLabel", { name: trail.name, ...walkedKind(trail) })}
      onPress={() => void openWalkedTrail(trail)}
      style={[s.bar, { backgroundColor: theme.colors.primaryContainer }]}
    >
      <MaterialIcons name={ICONS[status]} size={18} color={color} />
      <Text style={[s.name, { color }]} numberOfLines={1}>
        {status === "recording" ? trail.name : t(LABELS[status], { name: trail.name })}
      </Text>
      <Text style={{ color }}>{formatWalkedKm(distance)}</Text>
      {coverage && status !== "ended" && (
        <Text style={[s.percent, { color }]}>{t("walkTrail.percent", { percent: Math.floor(coverage.percent) })}</Text>
      )}
    </Pressable>
  );
}

const s = StyleSheet.create({
  bar: {
    height: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
  },
  name: {
    flex: 1,
    fontWeight: "700",
  },
  percent: {
    fontWeight: "800",
  },
});
