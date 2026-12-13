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
import { useAuth } from "@/components/auth/auth-provider";
import DeleteAccountModal from "@/components/auth/delete-account-modal";
import ErrorView from "@/components/status/error-view";
import LoadingIndicator from "@/components/status/loading-indicator";
import AccountBannedNotice from "@/components/user/profile-page/account-banned-notice";
import ProfileMenuItem from "@/components/user/profile-page/profile-menu-item";
import { Fontisto, MaterialCommunityIcons, MaterialIcons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { useFocusEffect } from "expo-router";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import BackToTopButton from "@/components/layout/back-to-top-button";
import { useBackToTop } from "@/hooks/useBackToTop";
import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Text, useTheme } from "react-native-paper";
import { logger } from "../../../services/logger";

export default function ProfilePageScreen() {
  const { t } = useTranslation();
  const [{ data: user, isLoading, isError, error, refetch }] = useAtom(stigviddUserAtom);
  const setError = useSetAtom(showErrorAtom);
  const {
    ref: scrollViewRef,
    visible: showBackToTop,
    onScroll,
    scrollToTop,
    hide,
  } = useBackToTop<React.ComponentRef<typeof ScrollView>>();
  const theme = useTheme();
  const [visible, setVisible] = useState(false);
  const { data: incomingFriendRequests } = useAtomValue(incomingRequestsAtom);
  const { data: incomingSharedHikes } = useAtomValue(incomingSharedHikesAtom);
  const incomingFriendRequestCount = incomingFriendRequests?.length ?? 0;
  const incomingSharedHikeRequestCount = incomingSharedHikes?.length ?? 0;
  const { logout } = useAuth();

  useFocusEffect(
    React.useCallback(() => {
      scrollViewRef.current?.scrollTo({ y: 0, animated: false });
      hide();
    }, [scrollViewRef, hide]),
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
    <View style={s.screen}>
      <ScrollView
        testID="profile-scroll"
        ref={scrollViewRef}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={[s.container, { backgroundColor: theme.colors.background }]}
      >
        <Text style={s.topTitle}>{t("profile.title")}</Text>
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
            <Text>{user?.email}</Text>
          </View>
        </View>
        {user?.bannedAt && <AccountBannedNotice bannedAt={user.bannedAt} />}
        <AchievementsCard />
        <View style={s.pressableChoicesContainer}>
          <ProfileMenuItem
            text={t("profile.friends")}
            route="/(tabs)/(profile-stack)/user/friends"
            icon={<MaterialCommunityIcons name="account-group" size={30} color={theme.colors.onSurfaceVariant} />}
            badge={incomingFriendRequestCount}
          />
          <ProfileMenuItem
            text={t("profile.favorites")}
            route="/(tabs)/(profile-stack)/user/favorites"
            icon={<MaterialCommunityIcons name="cards-heart" size={30} color={theme.colors.onSurfaceVariant} />}
          />
          <ProfileMenuItem
            text={t("profile.wishlist")}
            route="/(tabs)/(profile-stack)/user/wishlist"
            icon={<MaterialIcons name="star" size={30} color={theme.colors.onSurfaceVariant} />}
          />
          <ProfileMenuItem
            text={t("profile.createHike")}
            route="/(tabs)/(profile-stack)/user/create-hike"
            icon={<MaterialIcons name="hiking" size={30} color={theme.colors.onSurfaceVariant} />}
          />
          <ProfileMenuItem
            text={t("profile.myHikes")}
            route="/(tabs)/(profile-stack)/user/my-hikes"
            icon={<MaterialCommunityIcons name="map-legend" size={30} color={theme.colors.onSurfaceVariant} />}
          />
          <ProfileMenuItem
            text={t("profile.myPublishedHikes")}
            route="/(tabs)/(profile-stack)/user/published-hikes"
            icon={<MaterialCommunityIcons name="upload" size={30} color={theme.colors.onSurfaceVariant} />}
          />
          <ProfileMenuItem
            text={t("profile.sharedHikes")}
            route="/(tabs)/(profile-stack)/user/shared-hikes"
            icon={<Fontisto name="map" size={26} color={theme.colors.onSurfaceVariant} />}
            badge={incomingSharedHikeRequestCount}
          />
          <ProfileMenuItem
            text={t("profile.about")}
            route="/(tabs)/(profile-stack)/about"
            icon={<MaterialIcons name="perm-device-info" size={30} color={theme.colors.onSurfaceVariant} />}
          />
          <View testID="profile-account-actions" style={s.accountActionsContainer}>
            <Pressable accessibilityRole="button" hitSlop={24} onPress={handleSignOut}>
              <Text style={s.actionText}>{t("auth.logout")}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" hitSlop={24} onPress={() => setVisible(true)}>
              <Text style={s.actionText}>{t("profile.deleteAccount")}</Text>
            </Pressable>
          </View>
        </View>
        <DeleteAccountModal visible={visible} onDismiss={() => setVisible(false)} />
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
    flexGrow: 1,
    padding: 10,
    gap: 10,
  },
  topTitle: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 16,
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
    flexDirection: "column",
    justifyContent: "center",
  },
  pressableChoicesContainer: {
    flexDirection: "column",
    gap: 15,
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
