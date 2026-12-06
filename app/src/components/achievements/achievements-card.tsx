// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import AchievementsOffDialog from "@/components/achievements/achievements-off-dialog";
import { BADGE_CATEGORY_COLORS } from "@/constants/badge-icons";
import { BORDER_RADIUS } from "@/constants/constants";
import { useAchievementSettings } from "@/hooks/achievements/useAchievementSettings";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import { Button, Text, useTheme } from "react-native-paper";

// keep-comment: the profile's achievements entry; issues 13 and 15 replace the "on" state with the dashboard
export default function AchievementsCard() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { settingsQuery, setEnabled, deleteAll } = useAchievementSettings();
  const [offDialogVisible, setOffDialogVisible] = useState(false);
  const busy = setEnabled.isPending || deleteAll.isPending;

  // keep-comment: without settings the card has nothing true to say, so it stays out of the way
  if (!settingsQuery.data) {
    return null;
  }

  function turnOff() {
    setOffDialogVisible(false);
    setEnabled.mutate(false);
  }

  function turnOffAndDelete() {
    setOffDialogVisible(false);
    deleteAll.mutate();
  }

  return (
    <View testID="achievements-card" style={[s.card, { backgroundColor: theme.colors.surface }]}>
      <View style={s.header}>
        <MaterialCommunityIcons name="medal-outline" size={30} color={BADGE_CATEGORY_COLORS.distance} />
        <Text style={s.title}>{t("achievements.cardTitle")}</Text>
      </View>
      {settingsQuery.data.enabled ? (
        <>
          <Text style={[s.text, { color: theme.colors.onSurfaceVariant }]}>{t("achievements.onText")}</Text>
          <Pressable
            testID="achievements-turn-off"
            hitSlop={12}
            disabled={busy}
            onPress={() => setOffDialogVisible(true)}
            accessibilityRole="button"
            style={s.turnOff}
          >
            <Text style={{ color: theme.colors.error }}>{t("achievements.turnOff")}</Text>
          </Pressable>
        </>
      ) : (
        <>
          <Text style={[s.text, { color: theme.colors.onSurfaceVariant }]}>{t("achievements.cardText")}</Text>
          <Button
            testID="achievements-turn-on"
            mode="contained"
            loading={setEnabled.isPending}
            disabled={busy}
            onPress={() => setEnabled.mutate(true)}
            style={s.turnOn}
          >
            {t("achievements.turnOn")}
          </Button>
        </>
      )}
      <AchievementsOffDialog
        visible={offDialogVisible}
        onDismiss={() => setOffDialogVisible(false)}
        onTurnOff={turnOff}
        onTurnOffAndDelete={turnOffAndDelete}
      />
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
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
  },
  text: {
    fontSize: 14,
    lineHeight: 20,
  },
  turnOn: {
    alignSelf: "flex-start",
    borderRadius: BORDER_RADIUS,
  },
  turnOff: {
    alignSelf: "flex-start",
  },
});
