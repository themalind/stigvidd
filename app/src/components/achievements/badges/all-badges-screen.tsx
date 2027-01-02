// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import ScreenHeader from "@/components/layout/screen-header";
import TabScreen from "@/components/layout/tab-screen";
import ErrorView from "@/components/status/error-view";
import LoadingIndicator from "@/components/status/loading-indicator";
import NoticeBanner from "@/components/status/notice-banner";
import { SCREEN_PADDING } from "@/constants/constants";
import { useAchievements } from "@/hooks/achievements/useAchievements";
import { useAchievementSettings } from "@/hooks/achievements/useAchievementSettings";
import { badgeOverview, knownBadges } from "@/utils/achievements/badges";
import { router, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet } from "react-native";
import BadgeAreaSection from "./badge-area-section";
import BadgeChallengeSection from "./badge-challenge-section";
import BadgeGrid from "./badge-grid";
import BadgeLadderCard from "./badge-ladder-card";
import BadgeSection from "./badge-section";

// keep-comment: every badge: the ones with levels, the ones about walks, the challenges, the areas, the unlocked, the ones on the way and the secret ones
export default function AllBadgesScreen() {
  const { t } = useTranslation();
  const { achievementsQuery } = useAchievements();
  const { data, isError, error, refetch } = achievementsQuery;
  const { settingsQuery } = useAchievementSettings();
  const turnedOff = settingsQuery.data?.enabled === false;

  // keep-comment: turned off on another phone, so there are no badges to wait for; on focus, since dismissTo is dropped from another tab
  useFocusEffect(
    useCallback(() => {
      if (turnedOff) router.dismissTo("/(tabs)/(profile-stack)/profile-page");
    }, [turnedOff]),
  );

  if (isError && !data) return <ErrorView error={error} onRetry={() => void refetch()} />;
  if (!data) return <LoadingIndicator />;

  const badges = knownBadges(data.achievements);
  const { unlockedCount, total, ladders, walks, challenges, areas, unlocked, upcoming, secret } = badgeOverview(badges);
  const hasUnknown = badges.length < data.achievements.length;

  return (
    <TabScreen
      testID="all-badges-screen"
      header={
        <ScreenHeader
          title={t("badges.allTitle")}
          subtitle={t("badges.unlockedOfTotal", { unlocked: unlockedCount, total })}
        />
      }
      contentContainerStyle={s.container}
      showsVerticalScrollIndicator={false}
    >
      {hasUnknown && <NoticeBanner testID="badges-update-app" icon="system-update" title={t("badges.updateApp")} />}
      {ladders.length > 0 && (
        <BadgeSection testID="badges-levels" title={t("badges.levels")}>
          {ladders.map((ladder) => (
            <BadgeLadderCard key={ladder.family.text} ladder={ladder} />
          ))}
        </BadgeSection>
      )}
      {walks.ladders.length + walks.single.length > 0 && (
        <BadgeSection testID="badges-walks" title={t("badges.walks")}>
          {walks.ladders.map((ladder) => (
            <BadgeLadderCard key={ladder.family.text} ladder={ladder} />
          ))}
          {walks.single.length > 0 && <BadgeGrid badges={walks.single} />}
        </BadgeSection>
      )}
      {challenges.length > 0 && <BadgeChallengeSection challenges={challenges} />}
      {areas.started.length + areas.untouched.length > 0 && <BadgeAreaSection areas={areas} />}
      {unlocked.length > 0 && (
        <BadgeSection testID="badges-unlocked" title={t("badges.unlocked")}>
          <BadgeGrid badges={unlocked} />
        </BadgeSection>
      )}
      {upcoming.length > 0 && (
        <BadgeSection testID="badges-upcoming" title={t("badges.upcoming")}>
          <BadgeGrid badges={upcoming} />
        </BadgeSection>
      )}
      {secret.total > 0 && (
        <BadgeSection
          testID="badges-secret"
          title={t("badges.secret")}
          note={t("badges.secretFound", { unlocked: secret.unlockedCount, total: secret.total })}
        >
          <BadgeGrid badges={[...secret.unlocked, ...secret.upcoming]} />
        </BadgeSection>
      )}
    </TabScreen>
  );
}

const s = StyleSheet.create({
  container: {
    paddingTop: 8,
    paddingBottom: 40,
    paddingHorizontal: SCREEN_PADDING,
    gap: 24,
  },
});
