// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { MaterialIcons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { Platform, Pressable, type StyleProp, StyleSheet, View, type ViewStyle } from "react-native";
import { useTheme } from "react-native-paper";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";

const SIZE = 44;
const EDGE = 16;
const FILL_OPACITY = 0.88;

export const BACK_TO_TOP_CLEARANCE = SIZE + EDGE * 2;

interface Props {
  visible: boolean;
  onPress: () => void;
}

// keep-comment: the content's bottom padding, at least enough for the last row to scroll clear of the button
export function withBackToTopClearance(style: StyleProp<ViewStyle>): StyleProp<ViewStyle> {
  const flat = StyleSheet.flatten(style);
  const own = flat?.paddingBottom ?? flat?.paddingVertical ?? flat?.padding;
  return [style, { paddingBottom: Math.max(typeof own === "number" ? own : 0, BACK_TO_TOP_CLEARANCE) }];
}

// keep-comment: round like BackButton, the deliberate exception to BORDER_RADIUS; TabScreen places it
export default function BackToTopButton({ visible, onPress }: Props) {
  const theme = useTheme();
  const { t } = useTranslation();

  if (!visible) return null;

  return (
    <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(120)} style={s.anchor}>
      <Pressable
        testID="back-to-top"
        onPress={onPress}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={t("common.backToTop")}
        style={({ pressed }) => [
          s.button,
          {
            borderColor: theme.colors.outlineVariant,
            opacity: pressed ? 0.6 : 1,
          },
        ]}
      >
        <View testID="back-to-top-fill" style={[s.fill, { backgroundColor: theme.colors.surface }]} />
        <MaterialIcons name="arrow-upward" size={24} color={theme.colors.onSurface} />
      </Pressable>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  anchor: {
    position: "absolute",
    right: EDGE,
    bottom: EDGE,
  },
  button: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
    // keep-comment: iOS only, an Android elevation shadow shows through the see-through fill as a dark ring
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOpacity: 0.14,
        shadowRadius: 4,
        shadowOffset: { width: 0, height: 1 },
      },
    }),
  },
  fill: {
    ...StyleSheet.absoluteFill,
    borderRadius: SIZE / 2,
    opacity: FILL_OPACITY,
  },
});
