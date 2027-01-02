// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { incomingRequestsAtom, incomingSharedHikesAtom } from "@/atoms/friends-atoms";
import { showErrorAtom } from "@/atoms/snackbar-atoms";
import { stigviddUserAtom } from "@/atoms/user-atoms";
import AchievementsCard from "@/components/achievements/achievements-card";
import TitleButton from "@/components/achievements/titles/title-button";
import { useAuth } from "@/components/auth/auth-provider";
import DeleteAccountModal from "@/components/auth/delete-account-modal";
import Heading from "@/components/layout/heading";
import SettingsMenu from "@/components/settings/settings-menu";
import { PROFILE_SETTINGS_ROUTES } from "@/components/settings/settings-routes";
import ErrorView from "@/components/status/error-view";
import LoadingIndicator from "@/components/status/loading-indicator";
import AccountBannedNotice from "@/components/user/profile-page/account-banned-notice";
import ProfileMenuItem from "@/components/user/profile-page/profile-menu-item";
import { SCREEN_TOP_GAP } from "@/constants/constants";
import { useAchievements } from "@/hooks/achievements/useAchievements";
import { Fontisto, MaterialCommunityIcons, MaterialIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useFocusEffect } from "expo-router";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import TabScreen, { type TabScreenHandle } from "@/components/layout/tab-screen";
import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import { Text, useTheme } from "react-native-paper";
import { logger } from "../../../services/logger";

export default function ProfilePageScreen() {
  const { t } = useTranslation();
  const [{ data: user, isLoading, isError, error, refetch }] = useAtom(stigviddUserAtom);
  const setError = useSetAtom(showErrorAtom);
  const screenRef = useRef<TabScreenHandle>(null);
  const theme = useTheme();
  const [visible, setVisible] = useState(false);
  const { data: incomingFriendRequests } = useAtomValue(incomingRequestsAtom);
  const { data: incomingSharedHikes } = useAtomValue(incomingSharedHikesAtom);
  const incomingFriendRequestCount = incomingFriendRequests?.length ?? 0;
  const incomingSharedHikeRequestCount = incomingSharedHikes?.length ?? 0;
  const { logout } = useAuth();
  const { enabled: achievementsOn, achievementsQuery } = useAchievements();
  // keep-comment: turned off on another phone, they are still cached here
  const achievements = (achievementsOn && achievementsQuery.data?.achievements) || [];

  useFocusEffect(
    useCallback(() => {
      screenRef.current?.scrollToTop(false);
    }, []),
  );

  if (isLoading) {
    return <LoadingIndicator />;
  }

  // A failed refetch keeps the cached data, so the error screen is only for having nothing to show. keep-comment: refetch-error semantics
  if (isError && !user) {
    return <ErrorView error={error} onRetry={refetch} />;
  }

  async function handleSignOut() {
    try {
      await logout();
    } catch (e) {
      logger.error("Sign-out failed", { error: String(e) });
      setError(t("auth.couldNotLogout"));
    }
    // No navigation needed: logout() flips userAtom → the (profile-stack) guard keep-comment: non-obvious why there is no navigate
    // swaps the protected screens for the login screen in place. keep-comment: non-obvious why there is no navigate
  }

  return (
    <>
      <TabScreen ref={screenRef} testID="profile-scroll" contentContainerStyle={s.container}>
        <Heading style={s.topTitle}>{t("profile.title")}</Heading>
        <View style={s.userInfoContainer}>
          <Image
            source={
              theme.dark
                ? require("../../../assets/images/wizard-darkmode.png")
                : require("../../../assets/images/wizard-lightmode.png")
            }
            testID="profile-avatar"
            style={[s.image, { borderColor: theme.colors.outline }]}
          />
          <View style={s.userProfileInfoText}>
            <Text>{user?.nickName}</Text>
            <TitleButton achievements={achievements} />
            <Text>{user?.email}</Text>
          </View>
        </View>
        {user?.bannedAt && <AccountBannedNotice bannedAt={user.bannedAt} />}
        <AchievementsCard />
        <View style={s.pressableChoicesContainer}>
          <ProfileMenuItem
            testID="profile-friends"
            text={t("profile.friends")}
            route="/(tabs)/(profile-stack)/user/friends"
            icon={<MaterialCommunityIcons name="account-group" size={30} color={theme.colors.onSurfaceVariant} />}
            badge={incomingFriendRequestCount}
          />
          <ProfileMenuItem
            testID="profile-favorites"
            text={t("profile.favorites")}
            route="/(tabs)/(profile-stack)/user/favorites"
            icon={<MaterialCommunityIcons name="cards-heart" size={30} color={theme.colors.onSurfaceVariant} />}
          />
          <ProfileMenuItem
            testID="profile-wishlist"
            text={t("profile.wishlist")}
            route="/(tabs)/(profile-stack)/user/wishlist"
            icon={<MaterialIcons name="star" size={30} color={theme.colors.onSurfaceVariant} />}
          />
          <ProfileMenuItem
            testID="profile-create-hike"
            text={t("profile.createHike")}
            route="/(tabs)/(profile-stack)/user/create-hike"
            icon={<MaterialIcons name="hiking" size={30} color={theme.colors.onSurfaceVariant} />}
          />
          <ProfileMenuItem
            testID="profile-my-hikes"
            text={t("profile.myHikes")}
            route="/(tabs)/(profile-stack)/user/my-hikes"
            icon={<MaterialCommunityIcons name="map-legend" size={30} color={theme.colors.onSurfaceVariant} />}
          />
          <ProfileMenuItem
            testID="profile-published-hikes"
            text={t("profile.myPublishedHikes")}
            route="/(tabs)/(profile-stack)/user/published-hikes"
            icon={<MaterialCommunityIcons name="upload" size={30} color={theme.colors.onSurfaceVariant} />}
          />
          <ProfileMenuItem
            testID="profile-shared-hikes"
            text={t("profile.sharedHikes")}
            route="/(tabs)/(profile-stack)/user/shared-hikes"
            icon={<Fontisto name="map" size={26} color={theme.colors.onSurfaceVariant} />}
            badge={incomingSharedHikeRequestCount}
          />
          <Heading style={s.sectionTitle}>{t("settings.title")}</Heading>
          <SettingsMenu routes={PROFILE_SETTINGS_ROUTES} />
          <View testID="profile-account-actions" style={s.accountActionsContainer}>
            <Pressable testID="profile-logout" accessibilityRole="button" hitSlop={24} onPress={handleSignOut}>
              <Text style={s.actionText}>{t("auth.logout")}</Text>
            </Pressable>
            <Pressable
              testID="profile-delete-account"
              accessibilityRole="button"
              hitSlop={24}
              onPress={() => setVisible(true)}
            >
              <Text style={s.actionText}>{t("profile.deleteAccount")}</Text>
            </Pressable>
          </View>
        </View>
      </TabScreen>
      <DeleteAccountModal visible={visible} onDismiss={() => setVisible(false)} />
    </>
  );
}

const s = StyleSheet.create({
  container: {
    flexGrow: 1,
    padding: 10,
    paddingTop: SCREEN_TOP_GAP,
    gap: 10,
  },
  topTitle: {
    alignSelf: "flex-start",
    paddingBottom: 10,
  },
  userInfoContainer: {
    flexDirection: "row",
    gap: 20,
    paddingBottom: 20,
  },
  image: {
    height: 80,
    width: 80,
    borderWidth: 1,
    borderRadius: 50,
  },
  userProfileInfoText: {
    flex: 1,
    flexDirection: "column",
    justifyContent: "center",
  },
  pressableChoicesContainer: {
    flexDirection: "column",
    gap: 15,
  },
  sectionTitle: {
    paddingTop: 15,
  },
  accountActionsContainer: {
    alignItems: "center",
    gap: 20,
    paddingTop: 30,
  },
  actionText: {
    textDecorationLine: "underline",
    fontSize: 16,
  },
});
