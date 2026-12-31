// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { BORDER_RADIUS, MAP_CONTROL_HEIGHT, SCREEN_PADDING } from "@/constants/constants";
import { useCurrentPosition } from "@maplibre/maplibre-react-native";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { ActivityIndicator, Text, useTheme } from "react-native-paper";

type Props = {
  // False when no position is on its way, e.g. without permission.
  enabled?: boolean;
  // From the map's top edge, for a map that runs up behind the status bar.
  top?: number;
};

// Over the top left corner of a map until the user's dot shows. keep-comment: useCurrentPosition is what the dot itself waits for
export default function LocatingPill({ enabled = true, top = SCREEN_PADDING }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const currentPosition = useCurrentPosition({ enabled });

  if (!enabled || currentPosition) return null;

  return (
    <View
      testID="locating-pill"
      style={[s.pill, { top, backgroundColor: theme.colors.elevation.level3 }]}
      pointerEvents="none"
    >
      <ActivityIndicator size={16} color={theme.colors.onSurface} />
      <Text variant="bodySmall" style={{ color: theme.colors.onSurface }}>
        {t("map.locating")}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  pill: {
    position: "absolute",
    left: SCREEN_PADDING,
    minHeight: MAP_CONTROL_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: BORDER_RADIUS,
  },
});
