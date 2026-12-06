// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { LatLng, WalkedTrail } from "@/data/types";
import { useOpenWalkedTrail } from "@/hooks/hike/useOpenWalkedTrail";
import { useTrailWalkCoverage } from "@/hooks/trail/useTrailWalkCoverage";
import { logger } from "@/services/logger";
import { MaterialIcons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet } from "react-native";
import { Text, useTheme } from "react-native-paper";

type Props = {
  trail: WalkedTrail;
  recording: boolean;
  distance: number;
  walk: LatLng[][];
};

// keep-comment: the recording bar while a trail is walked: its name, the distance and how much of it is covered; opens its follow screen
export default function TrailWalkBar({ trail, recording, distance, walk }: Props) {
  const theme = useTheme();
  const { t } = useTranslation();
  const openWalkedTrail = useOpenWalkedTrail();
  const coverage = useTrailWalkCoverage(trail.identifier, walk);
  const color = theme.colors.onPrimaryContainer;

  const open = () => {
    openWalkedTrail(trail).catch((error: unknown) =>
      logger.error("Opening the walked trail failed", { errorMessage: String(error) }),
    );
  };

  return (
    <Pressable
      testID="trail-walk-bar"
      accessibilityRole="button"
      accessibilityLabel={t("walkTrail.barOpenLabel", { name: trail.name })}
      onPress={open}
      style={[s.bar, { backgroundColor: theme.colors.primaryContainer }]}
    >
      <MaterialIcons name={recording ? "directions-walk" : "pause"} size={18} color={color} />
      <Text style={[s.name, { color }]} numberOfLines={1}>
        {recording ? trail.name : t("walkTrail.barPaused", { name: trail.name })}
      </Text>
      <Text style={{ color }}>{`${(distance / 1000).toFixed(2)} km`}</Text>
      {coverage && (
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
