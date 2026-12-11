// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { MaterialIcons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet } from "react-native";
import { useTheme } from "react-native-paper";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";

const SIZE = 44;

interface Props {
  visible: boolean;
  onPress: () => void;
}

// keep-comment: round like BackButton, the deliberate exception to BORDER_RADIUS; render it after the list in a flex: 1 parent, whose corner it pins to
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
            backgroundColor: theme.colors.surface,
            borderColor: theme.colors.outlineVariant,
            opacity: pressed ? 0.6 : 1,
          },
        ]}
      >
        <MaterialIcons name="arrow-upward" size={24} color={theme.colors.onSurface} />
      </Pressable>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  anchor: {
    position: "absolute",
    right: 16,
    bottom: 16,
  },
  button: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 3,
  },
});
