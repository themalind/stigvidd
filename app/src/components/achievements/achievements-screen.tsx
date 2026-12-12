// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import OwnTrail from "@/components/achievements/own-trail/own-trail";
import { ownTrailColors } from "@/components/achievements/own-trail/own-trail-colors";
import OwnTrailSummary from "@/components/achievements/own-trail/own-trail-summary";
import TurnOffAchievements from "@/components/achievements/turn-off-achievements";
import ScreenHeader from "@/components/layout/screen-header";
import ErrorView from "@/components/status/error-view";
import LoadingIndicator from "@/components/status/loading-indicator";
import { BORDER_RADIUS, SCREEN_PADDING } from "@/constants/constants";
import { useAchievements } from "@/hooks/achievements/useAchievements";
import { useOnFirstLoad } from "@/hooks/useOnFirstLoad";
import { track } from "@/services/analytics";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { ScrollView, StyleSheet, View } from "react-native";
import { type ComponentRef, useState } from "react";
import BackToTopButton from "@/components/layout/back-to-top-button";
import { useBackToTop } from "@/hooks/useBackToTop";
import { useTheme } from "react-native-paper";

// keep-comment: the achievements page; the badge grid (issue 13) goes below the trail
export default function AchievementsScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const {
    ref: scrollViewRef,
    visible: showBackToTop,
    onScroll,
    scrollToTop,
  } = useBackToTop<ComponentRef<typeof ScrollView>>();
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
    <View testID="achievements-screen" style={[s.screen, { backgroundColor: theme.colors.background }]}>
      <ScrollView
        ref={scrollViewRef}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={s.container}
        showsVerticalScrollIndicator={false}
      >
        <ScreenHeader title={t("achievements.pageTitle")} />
        <View style={s.content}>
          <View style={[s.trail, { backgroundColor: colors.background }]}>
            <OwnTrailSummary achievements={data} colors={colors} variant="full" />
            <OwnTrail variant="full" totalKm={data.totalKm} achievements={data.achievements} />
          </View>
          <TurnOffAchievements onTurnedOff={leave} />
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
  trail: {
    gap: 6,
    padding: 14,
    borderRadius: BORDER_RADIUS,
  },
});
