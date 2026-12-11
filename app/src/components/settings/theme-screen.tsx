// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { BORDER_RADIUS, SCREEN_PADDING } from "@/constants/constants";
import { APP_THEMES, AUTO_THEMES, type AppTheme, type ThemeChoice } from "@/constants/theme";
import { useThemeChoice } from "@/hooks/theme/useThemeChoice";
import ScreenHeader from "@/components/layout/screen-header";
import ThemePreview from "@/components/settings/theme-preview";
import { MaterialIcons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import type { ComponentRef } from "react";
import BackToTopButton from "@/components/layout/back-to-top-button";
import { useBackToTop } from "@/hooks/useBackToTop";
import { Text, useTheme } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type OptionColors = { background: string; text: string; subtext: string; stripes: string[] };

export default function ThemeScreen() {
  const theme = useTheme();
  const {
    ref: scrollViewRef,
    visible: showBackToTop,
    onScroll,
    scrollToTop,
  } = useBackToTop<ComponentRef<typeof ScrollView>>();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { choice, chooseTheme } = useThemeChoice();

  const lightThemes = APP_THEMES.filter((item) => !item.theme.dark);
  const darkThemes = APP_THEMES.filter((item) => item.theme.dark);

  function renderOption(id: ThemeChoice, label: string, colors: OptionColors, description?: string) {
    const selected = choice === id;
    return (
      <Pressable
        key={id}
        testID={`theme-option-${id}`}
        accessibilityRole="radio"
        accessibilityState={{ checked: selected }}
        onPress={() => chooseTheme(id)}
        style={[
          s.option,
          {
            backgroundColor: colors.background,
            borderColor: selected ? theme.colors.primary : theme.colors.outlineVariant,
            borderWidth: selected ? 2 : 1,
          },
        ]}
      >
        <View style={s.stripes}>
          {colors.stripes.map((color, index) => (
            <View key={index} testID={`theme-stripe-${id}-${index}`} style={[s.stripe, { backgroundColor: color }]} />
          ))}
        </View>
        <View style={s.optionText}>
          <Text variant="titleSmall" style={{ color: colors.text }}>
            {label}
          </Text>
          {description && (
            <Text variant="bodySmall" style={{ color: colors.subtext }}>
              {description}
            </Text>
          )}
        </View>
        {selected && <MaterialIcons name="check" size={24} color={colors.text} />}
      </Pressable>
    );
  }

  const systemColors: OptionColors = {
    background: theme.colors.surface,
    text: theme.colors.onSurface,
    subtext: theme.colors.onSurfaceVariant,
    stripes: [AUTO_THEMES.light.colors.background, AUTO_THEMES.dark.colors.background],
  };

  return (
    <View testID="theme-screen-root" style={[s.screen, { paddingTop: 8, backgroundColor: theme.colors.background }]}>
      <ScreenHeader title={t("themes.title")} />
      <View style={[s.header, { borderBottomColor: theme.colors.outlineVariant }]}>
        <View style={s.previewSection}>
          <Text variant="labelLarge" style={{ color: theme.colors.onSurfaceVariant }}>
            {t("themes.preview.heading")}
          </Text>
          <ThemePreview choice={choice} />
        </View>
      </View>

      <ScrollView
        testID="theme-screen"
        ref={scrollViewRef}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={[s.content, { paddingBottom: insets.bottom + 32 }]}
      >
        <View accessibilityRole="radiogroup" style={s.list}>
          {renderOption("auto", t("themes.system"), systemColors, t("themes.systemDescription"))}

          <Text variant="labelLarge" style={[s.groupLabel, { color: theme.colors.onSurfaceVariant }]}>
            {t("themes.light")}
          </Text>
          {lightThemes.map((item) => renderOption(item.id, t(`themes.${item.id}`), themeColors(item.theme)))}

          <Text variant="labelLarge" style={[s.groupLabel, { color: theme.colors.onSurfaceVariant }]}>
            {t("themes.dark")}
          </Text>
          {darkThemes.map((item) => renderOption(item.id, t(`themes.${item.id}`), themeColors(item.theme)))}
        </View>
      </ScrollView>
      <BackToTopButton visible={showBackToTop} onPress={scrollToTop} />
    </View>
  );
}

function themeColors({ colors }: AppTheme): OptionColors {
  return {
    background: colors.background,
    text: colors.onBackground,
    subtext: colors.onSurfaceVariant,
    stripes: [colors.primary, colors.secondary, colors.tertiary],
  };
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    paddingHorizontal: SCREEN_PADDING,
    paddingTop: 8,
    paddingBottom: 24,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  previewSection: { gap: 8 },
  content: { paddingHorizontal: SCREEN_PADDING, paddingTop: 24 },
  list: { gap: 10 },
  groupLabel: { marginTop: 8 },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    minHeight: 56,
    paddingRight: 12,
    borderRadius: BORDER_RADIUS,
    overflow: "hidden",
  },
  stripes: { flexDirection: "row", alignSelf: "stretch", width: 96 },
  stripe: { flex: 1 },
  optionText: { flex: 1, gap: 2, paddingVertical: 12 },
});
