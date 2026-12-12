// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import ScreenHeader from "@/components/layout/screen-header";
import {
  BORDER_RADIUS,
  PRIVACY_POLICY_URL,
  SCREEN_PADDING,
  SOURCE_CODE_URL,
  TERMS_OF_USE_URL,
} from "@/constants/constants";
import Constants from "expo-constants";
import { Linking, ScrollView, StyleSheet, View } from "react-native";
import type { ComponentRef } from "react";
import BackToTopButton from "@/components/layout/back-to-top-button";
import { useBackToTop } from "@/hooks/useBackToTop";
import { Text, useTheme } from "react-native-paper";
import { useTranslation } from "react-i18next";

export default function AboutScreen() {
  const theme = useTheme();
  const {
    ref: scrollViewRef,
    visible: showBackToTop,
    onScroll,
    scrollToTop,
  } = useBackToTop<ComponentRef<typeof ScrollView>>();
  const { t } = useTranslation();

  const features: string[] = t("about.features", { returnObjects: true });
  const version = Constants.expoConfig?.version;
  const email = t("about.contactEmail");

  return (
    <View testID="about-screen" style={[s.screen, { backgroundColor: theme.colors.background }]}>
      <ScrollView
        ref={scrollViewRef}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={s.container}
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader title="Stigvidd" />
        <View testID="about-content" style={s.content}>
          <Text variant="titleMedium" style={[s.tagline, { color: theme.colors.onBackground }]}>
            {t("about.tagline")}
          </Text>
          <Text variant="bodyMedium" style={[s.description, { color: theme.colors.onBackground }]}>
            {t("about.description")}
          </Text>

          <View
            testID="about-section-features"
            style={[s.section, { backgroundColor: theme.colors.secondaryContainer }]}
          >
            <Text variant="titleSmall" style={[s.sectionTitle, { color: theme.colors.onSecondaryContainer }]}>
              {t("about.featuresTitle")}
            </Text>
            {features.map((f, i) => (
              <View key={i} style={s.featureRow}>
                <Text style={{ color: theme.colors.onSecondaryContainer }}>{"•"}</Text>
                <Text variant="bodyMedium" style={[s.featureText, { color: theme.colors.onSecondaryContainer }]}>
                  {f}
                </Text>
              </View>
            ))}
          </View>

          <View
            testID="about-section-contact"
            style={[s.section, { backgroundColor: theme.colors.secondaryContainer }]}
          >
            <Text variant="titleSmall" style={[s.sectionTitle, { color: theme.colors.onSecondaryContainer }]}>
              {t("about.contactTitle")}
            </Text>
            <Text variant="bodyMedium" style={[s.featureText, { color: theme.colors.onSecondaryContainer }]}>
              {t("about.contactText")}
            </Text>
            <Text
              variant="bodyMedium"
              style={[s.link, { color: theme.colors.primary }]}
              onPress={() => Linking.openURL(`mailto:${email}`).catch(() => undefined)}
            >
              {email}
            </Text>
          </View>

          <View
            testID="about-section-privacy"
            style={[s.section, { backgroundColor: theme.colors.secondaryContainer }]}
          >
            <Text variant="titleSmall" style={[s.sectionTitle, { color: theme.colors.onSecondaryContainer }]}>
              {t("about.privacyTitle")}
            </Text>
            <Text variant="bodyMedium" style={[s.featureText, { color: theme.colors.onSecondaryContainer }]}>
              {t("about.privacyText")}
            </Text>
            <Text
              variant="bodyMedium"
              style={[s.link, { color: theme.colors.primary }]}
              onPress={() => Linking.openURL(PRIVACY_POLICY_URL).catch(() => undefined)}
            >
              {t("about.privacyLink")}
            </Text>
            <Text
              variant="bodyMedium"
              style={[s.link, { color: theme.colors.primary }]}
              onPress={() => Linking.openURL(TERMS_OF_USE_URL).catch(() => undefined)}
            >
              {t("about.termsLink")}
            </Text>
          </View>

          <View
            testID="about-section-data-source"
            style={[s.section, { backgroundColor: theme.colors.secondaryContainer }]}
          >
            <Text variant="titleSmall" style={[s.sectionTitle, { color: theme.colors.onSecondaryContainer }]}>
              {t("about.dataSourceTitle")}
            </Text>
            <Text variant="bodyMedium" style={[s.featureText, { color: theme.colors.onSecondaryContainer }]}>
              {t("about.dataSourceText")}
            </Text>
          </View>

          {/* keep-comment: the AGPL section 13 source offer to the backend's users; not decoration */}
          <View
            testID="about-section-licence"
            style={[s.section, { backgroundColor: theme.colors.secondaryContainer }]}
          >
            <Text variant="titleSmall" style={[s.sectionTitle, { color: theme.colors.onSecondaryContainer }]}>
              {t("about.licenceTitle")}
            </Text>
            <Text variant="bodyMedium" style={[s.featureText, { color: theme.colors.onSecondaryContainer }]}>
              {t("about.licenceText")}
            </Text>
            <Text
              variant="bodyMedium"
              style={[s.link, { color: theme.colors.primary }]}
              onPress={() => Linking.openURL(SOURCE_CODE_URL).catch(() => undefined)}
            >
              {t("about.licenceLink")}
            </Text>
          </View>

          {version ? (
            <Text variant="bodySmall" style={[s.version, { color: theme.colors.outline }]}>
              {t("about.versionLabel")} {version}
            </Text>
          ) : null}
          <Text variant="bodySmall" style={[s.footer, { color: theme.colors.outline }]}>
            {t("about.footer")}
          </Text>
        </View>
      </ScrollView>
      <BackToTopButton visible={showBackToTop} onPress={scrollToTop} />
    </View>
  );
}

const s = StyleSheet.create({
  screen: {
    flex: 1,
  },
  container: {
    paddingTop: 8,
    paddingBottom: 40,
    gap: 8,
  },
  content: {
    paddingHorizontal: SCREEN_PADDING,
    gap: 16,
  },
  tagline: {
    fontFamily: "Inter_600SemiBold",
  },
  description: {
    lineHeight: 22,
  },
  section: {
    borderRadius: BORDER_RADIUS,
    padding: 16,
    gap: 8,
  },
  sectionTitle: {
    fontWeight: "bold",
    marginBottom: 4,
  },
  featureRow: {
    flexDirection: "row",
    gap: 8,
    alignItems: "flex-start",
  },
  featureText: {
    flex: 1,
    lineHeight: 20,
  },
  link: {
    fontWeight: "600",
  },
  version: {
    textAlign: "center",
    marginTop: 8,
  },
  footer: {
    textAlign: "center",
  },
});
