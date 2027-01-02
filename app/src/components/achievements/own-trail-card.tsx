// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import OwnTrail from "@/components/achievements/own-trail/own-trail";
import { ownTrailColors } from "@/components/achievements/own-trail/own-trail-colors";
import OwnTrailSummary from "@/components/achievements/own-trail/own-trail-summary";
import ShimmerBlock from "@/components/skeletons/shimmer-block";
import { BORDER_RADIUS } from "@/constants/constants";
import { achievementsQueryOptions, useAchievements } from "@/hooks/achievements/useAchievements";
import { achievementSettingsQueryOptions } from "@/hooks/achievements/useAchievementSettings";
import { MaterialIcons } from "@expo/vector-icons";
import { useQueryClient } from "@tanstack/react-query";
import { router, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import { Text, useTheme } from "react-native-paper";

// keep-comment: the profile's way into achievements: the total km and the mini trail
export default function OwnTrailCard() {
  const { t } = useTranslation();
  const theme = useTheme();
  const colors = ownTrailColors(theme);
  const queryClient = useQueryClient();
  const { achievementsQuery } = useAchievements();
  const { data } = achievementsQuery;

  // keep-comment: the profile stays mounted beneath other screens, so what was saved or deleted there shows on return, also a title
  useFocusEffect(
    useCallback(() => {
      for (const { queryKey } of [achievementsQueryOptions, achievementSettingsQueryOptions]) {
        void queryClient.refetchQueries({ queryKey, type: "active" }, { cancelRefetch: false });
      }
    }, [queryClient]),
  );

  return (
    <Pressable
      testID="own-trail-card"
      accessibilityRole="button"
      accessibilityLabel={t("achievements.open")}
      onPress={() => router.push("/(tabs)/(profile-stack)/achievements")}
      style={[s.card, { backgroundColor: colors.background }]}
    >
      <View style={s.header}>
        <View style={s.summary}>
          {data ? (
            <OwnTrailSummary achievements={data} colors={colors} variant="mini" />
          ) : (
            <Text style={[s.title, { color: colors.text }]}>{t("achievements.pageTitle")}</Text>
          )}
        </View>
        <MaterialIcons name="chevron-right" size={24} color={colors.muted} />
      </View>
      {data ? (
        <OwnTrail variant="mini" totalKm={data.totalKm} achievements={data.achievements} />
      ) : (
        achievementsQuery.isPending && <ShimmerBlock style={s.placeholder} />
      )}
    </Pressable>
  );
}

const s = StyleSheet.create({
  card: {
    gap: 6,
    padding: 14,
    borderRadius: BORDER_RADIUS,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  summary: {
    flex: 1,
  },
  title: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 16,
  },
  placeholder: {
    height: 64,
  },
});
