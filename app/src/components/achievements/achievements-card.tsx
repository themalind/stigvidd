// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import AppButton from "@/components/display/app-button";
import AchievementsInfo from "@/components/achievements/achievements-info";
import OwnTrailCard from "@/components/achievements/own-trail-card";
import Heading from "@/components/layout/heading";
import { BORDER_RADIUS } from "@/constants/constants";
import { useAchievementSettings } from "@/hooks/achievements/useAchievementSettings";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { Text, useTheme } from "react-native-paper";

// keep-comment: the profile's achievements entry: an invitation while off, the mini trail while on
export default function AchievementsCard() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { settingsQuery, setEnabled } = useAchievementSettings();

  // keep-comment: without settings the card has nothing true to say, so it stays out of the way
  if (!settingsQuery.data) {
    return null;
  }

  if (settingsQuery.data.enabled) {
    return <OwnTrailCard />;
  }

  return (
    <View testID="achievements-card" style={[s.card, { backgroundColor: theme.colors.surface }]}>
      <View style={s.header}>
        <MaterialCommunityIcons name="medal-outline" size={30} color={theme.colors.primary} />
        <Heading style={s.title}>{t("achievements.cardTitle")}</Heading>
        <AchievementsInfo />
      </View>
      <Text style={[s.text, { color: theme.colors.onSurfaceVariant }]}>{t("achievements.cardText")}</Text>
      <AppButton
        testID="achievements-turn-on"
        mode="contained"
        loading={setEnabled.isPending}
        disabled={setEnabled.isPending}
        onPress={() => setEnabled.mutate(true)}
        style={s.turnOn}
      >
        {t("achievements.turnOn")}
      </AppButton>
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    gap: 12,
    padding: 15,
    borderRadius: BORDER_RADIUS,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  title: {
    flex: 1,
  },
  text: {
    fontSize: 14,
    lineHeight: 20,
  },
  turnOn: {
    alignSelf: "flex-start",
  },
});
