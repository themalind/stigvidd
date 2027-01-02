// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import AchievementsInfo from "@/components/achievements/achievements-info";
import BadgePreview from "@/components/achievements/badges/badge-preview";
import MonthKmRow from "@/components/achievements/month-km-row";
import OwnTrail from "@/components/achievements/own-trail/own-trail";
import { ownTrailColors } from "@/components/achievements/own-trail/own-trail-colors";
import OwnTrailSummary from "@/components/achievements/own-trail/own-trail-summary";
import TitleButton from "@/components/achievements/titles/title-button";
import TurnOffAchievements from "@/components/achievements/turn-off-achievements";
import ScreenHeader from "@/components/layout/screen-header";
import TabScreen from "@/components/layout/tab-screen";
import ErrorView from "@/components/status/error-view";
import LoadingIndicator from "@/components/status/loading-indicator";
import { BORDER_RADIUS, SCREEN_PADDING } from "@/constants/constants";
import { useAchievements } from "@/hooks/achievements/useAchievements";
import { useOnFirstLoad } from "@/hooks/useOnFirstLoad";
import { track } from "@/services/analytics";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { useState } from "react";
import { useTheme } from "react-native-paper";

// keep-comment: the achievements page: the user's title and own trail, this month's km, a few badges and turning achievements off
export default function AchievementsScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const colors = ownTrailColors(theme);
  const { achievementsQuery } = useAchievements();
  const { data: fetched, isError, error, refetch } = achievementsQuery;
  // keep-comment: turning off removes the query while the page is still sliding out, so it keeps what it last showed
  const [lastShown, setLastShown] = useState(fetched);
  if (fetched !== undefined && fetched !== lastShown) setLastShown(fetched);
  const data = fetched ?? lastShown;
  useOnFirstLoad(data, () => track("achievements.page_opened", {}));

  const leave = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/(profile-stack)/profile-page");
  };

  // keep-comment: a failed refetch keeps the cached data, so the error screen is only for having nothing to show
  if (isError && !data) return <ErrorView error={error} onRetry={() => void refetch()} />;
  if (!data) return <LoadingIndicator />;

  return (
    <TabScreen
      testID="achievements-screen"
      header={<ScreenHeader title={t("achievements.pageTitle")} actions={<AchievementsInfo />} />}
      contentContainerStyle={s.container}
      showsVerticalScrollIndicator={false}
    >
      <TitleButton achievements={data.achievements} />
      <View style={[s.trail, { backgroundColor: colors.background }]}>
        <OwnTrailSummary achievements={data} colors={colors} variant="full" />
        <OwnTrail variant="full" totalKm={data.totalKm} achievements={data.achievements} />
      </View>
      <MonthKmRow kmPerMonth={data.kmPerMonth} />
      <BadgePreview achievements={data.achievements} />
      <TurnOffAchievements onTurnedOff={leave} />
    </TabScreen>
  );
}

const s = StyleSheet.create({
  container: {
    paddingTop: 8,
    paddingBottom: 40,
    paddingHorizontal: SCREEN_PADDING,
    gap: 16,
  },
  trail: {
    gap: 6,
    padding: 14,
    borderRadius: BORDER_RADIUS,
  },
});
