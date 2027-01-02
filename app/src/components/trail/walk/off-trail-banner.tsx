// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { BORDER_RADIUS } from "@/constants/constants";
import { WalkedRoute } from "@/data/types";
import { walkedKind } from "@/utils/trail/walked-kind";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { Text, useTheme } from "react-native-paper";

// keep-comment: the walk runs beside the trail, too far to count; says so while it lasts
export default function OffTrailBanner({ trail, metres }: { trail: WalkedRoute; metres: number }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const color = theme.colors.onPrimaryContainer;

  return (
    <View
      testID="off-trail-banner"
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[s.banner, { backgroundColor: theme.colors.primaryContainer }]}
    >
      <Text style={[s.title, { color }]}>{t("walkTrail.offTrailTitle", walkedKind(trail))}</Text>
      <Text style={[s.text, { color }]}>{t("walkTrail.offTrailText", { metres, ...walkedKind(trail) })}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  banner: {
    gap: 4,
    padding: 12,
    borderRadius: BORDER_RADIUS,
  },
  title: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
  },
  text: {
    fontSize: 13,
    lineHeight: 18,
  },
});
