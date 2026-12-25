// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { BORDER_RADIUS, SLIM_BUTTON_HEIGHT } from "@/constants/constants";
import { openDirectionsToStart } from "@/utils/map/open-directions";
import { MaterialIcons } from "@expo/vector-icons";
import { Dimensions, Pressable, StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Text, useTheme } from "react-native-paper";

// keep-comment: on narrow phones the two corner badges would crowd, so directions shows only its icon (app is portrait-locked)
const COMPACT_DIRECTIONS = Dimensions.get("window").width < 380;

interface Props {
  label: string;
  onPress: () => void;
  // keep-comment: the full-cover Pressable swallows map touches, so the start marker's own tap cannot reach directions
  startPosition?: GeoJSON.Position;
  directionsMessage?: string;
}

// keep-comment: shared by every static map preview, so tapping one to open the follow view looks the same everywhere
export default function MapPreviewOverlay({ label, onPress, startPosition, directionsMessage }: Props) {
  const theme = useTheme();
  const { t } = useTranslation();

  return (
    <>
      <Pressable
        testID="map-preview-open"
        style={s.overlay}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
      >
        <View testID="map-preview-badge" style={[s.badge, { backgroundColor: theme.colors.surface }]}>
          <MaterialIcons name="open-in-full" size={16} color={theme.colors.onSurface} />
          <Text style={[s.badgeText, { color: theme.colors.onSurface }]}>{label}</Text>
        </View>
      </Pressable>
      {/* keep-comment: last, so its tap opens directions instead of the follow view */}
      {startPosition && (
        <Pressable
          testID="map-preview-directions"
          style={[s.directions, { backgroundColor: theme.colors.surface }]}
          onPress={() => openDirectionsToStart(startPosition, t, directionsMessage)}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={t("map.directions")}
        >
          <MaterialIcons name="directions" size={16} color={theme.colors.onSurface} />
          {!COMPACT_DIRECTIONS && (
            <Text style={[s.badgeText, { color: theme.colors.onSurface }]}>{t("map.directions")}</Text>
          )}
        </Pressable>
      )}
    </>
  );
}

const s = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    alignItems: "flex-end",
    justifyContent: "flex-end",
    padding: 10,
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    minHeight: SLIM_BUTTON_HEIGHT,
    borderRadius: BORDER_RADIUS,
    opacity: 0.95,
  },
  directions: {
    position: "absolute",
    left: 10,
    bottom: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    minHeight: SLIM_BUTTON_HEIGHT,
    borderRadius: BORDER_RADIUS,
    opacity: 0.95,
  },
  badgeText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
});
