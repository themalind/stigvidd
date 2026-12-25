// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { pendingEventInvitationsCountAtom } from "@/atoms/event-atoms";
import { pendingNotificationsCountAtom } from "@/atoms/friends-atoms";
import { BADGE_FONT_FAMILY, BADGE_FONT_SIZE, BADGE_SIZE } from "@/components/display/count-badge";
import Header from "@/components/layout/header";
import OfflineBanner from "@/components/status/offline-banner";
import RecordingBar from "@/components/hike/recording-bar";
import { BottomTabBar } from "expo-router/tabs";
import { FontAwesome, Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { Tabs, usePathname, useSegments } from "expo-router";
import { useAtomValue } from "jotai";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import { useTranslation } from "react-i18next";
import { useAuth } from "@/components/auth/auth-provider";

export default function TabsLayout() {
  const theme = useTheme();
  const { t } = useTranslation();
  const pathname = usePathname();
  const segments = useSegments() as string[];
  const { isAuthenticated } = useAuth();
  const incomingCount = useAtomValue(pendingNotificationsCountAtom);
  const invitationCount = useAtomValue(pendingEventInvitationsCountAtom);
  const badgeStyle = {
    color: theme.colors.onTertiary,
    backgroundColor: theme.colors.tertiary,
    minWidth: BADGE_SIZE,
    height: BADGE_SIZE,
    borderRadius: BADGE_SIZE / 2,
    lineHeight: BADGE_SIZE - 1,
    fontSize: BADGE_FONT_SIZE,
    fontFamily: BADGE_FONT_FAMILY,
  };

  // keep-comment: usePathname() lags one transition behind Stack.Protected's swap on login,
  // keep-comment: so the profile tab reads isAuthenticated instead
  const onProfileTab = segments.includes("(profile-stack)");
  const shouldShowHeader = onProfileTab
    ? isAuthenticated
    : !pathname.includes("/login") && !pathname.includes("/register");

  return (
    <>
      {shouldShowHeader && <Header />}
      <OfflineBanner clearStatusBar={!shouldShowHeader} />
      <Tabs
        tabBar={(props) => (
          <>
            <RecordingBar signedIn={isAuthenticated} />
            <BottomTabBar {...props} />
          </>
        )}
        screenOptions={{
          tabBarStyle: {
            backgroundColor: theme.dark ? "#000000" : "#ffffff",
            borderTopColor: theme.colors.outline,
          },
          tabBarBackground: () => <View style={{ flex: 1, backgroundColor: theme.dark ? "#000000" : "#ffffff" }} />,
          tabBarIconStyle: {
            marginTop: 8,
          },
          tabBarShowLabel: false,
          tabBarActiveTintColor: theme.colors.onTertiaryContainer,
          tabBarInactiveTintColor: theme.colors.onBackground,
          headerShown: false,
        }}
      >
        <Tabs.Screen
          name="(home)"
          options={{
            title: t("tabs.home"),
            tabBarAccessibilityLabel: t("tabs.home"),
            tabBarButtonTestID: "tab-home",
            tabBarIcon: ({ focused }) =>
              focused ? (
                <Ionicons name="home" size={30} color={theme.colors.onTertiaryContainer} />
              ) : (
                <Ionicons name="home-outline" size={30} color={theme.colors.onBackground} />
              ),
          }}
        />
        <Tabs.Screen
          name="(map)"
          options={{
            title: t("tabs.map"),
            tabBarAccessibilityLabel: t("tabs.map"),
            tabBarButtonTestID: "tab-map",
            tabBarIcon: ({ focused }) =>
              focused ? (
                <FontAwesome name="map" size={28} color={theme.colors.onTertiaryContainer} />
              ) : (
                <FontAwesome name="map-o" size={25} color={theme.colors.onBackground} />
              ),
          }}
        />
        <Tabs.Screen
          name="trails"
          options={{
            title: t("tabs.trails"),
            tabBarAccessibilityLabel: t("tabs.trails"),
            tabBarButtonTestID: "tab-trails",
            tabBarIcon: ({ focused }) =>
              focused ? (
                <Ionicons name="trail-sign-sharp" size={30} color={theme.colors.onTertiaryContainer} />
              ) : (
                <Ionicons name="trail-sign-outline" size={30} color={theme.colors.onBackground} />
              ),
          }}
        />
        <Tabs.Screen
          name="events"
          options={{
            title: t("tabs.events"),
            tabBarAccessibilityLabel: t("tabs.events"),
            tabBarButtonTestID: "tab-events",
            tabBarIcon: ({ focused }) =>
              focused ? (
                <MaterialCommunityIcons name="calendar-month" size={29} color={theme.colors.onTertiaryContainer} />
              ) : (
                <MaterialCommunityIcons name="calendar-month-outline" size={29} color={theme.colors.onBackground} />
              ),
            tabBarBadge: invitationCount > 0 ? invitationCount : undefined,
            tabBarBadgeStyle: badgeStyle,
          }}
        />
        <Tabs.Screen
          name="(profile-stack)"
          options={{
            title: t("tabs.profile"),
            tabBarAccessibilityLabel: t("tabs.profile"),
            tabBarButtonTestID: "tab-profile",
            tabBarIcon: ({ focused }) =>
              focused ? (
                <MaterialCommunityIcons name="account-box" size={30} color={theme.colors.onTertiaryContainer} />
              ) : (
                <MaterialCommunityIcons name="account-box-outline" size={30} color={theme.colors.onBackground} />
              ),
            tabBarBadge: incomingCount > 0 ? incomingCount : undefined,
            tabBarBadgeStyle: badgeStyle,
          }}
        />
        <Tabs.Screen
          name="(settings)"
          options={{
            // Off the bar only: a focused tab with href null redirects to the start tab. keep-comment: expo-router 58 behaviour
            tabBarItemStyle: { display: "none" },
          }}
        />
      </Tabs>
    </>
  );
}
