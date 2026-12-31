// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import AppButton from "@/components/display/app-button";
import Heading from "@/components/layout/heading";
import ScreenHeader from "@/components/layout/screen-header";
import LoadingIndicator from "@/components/status/loading-indicator";
import LocationDisclosureDialog from "@/components/hike/recorder/location-disclosure-dialog";
import RecordingInfoDialog from "@/components/hike/recorder/recording-info-dialog";
import HikeRecorder from "@/components/hike/recorder/hike-recorder";
import { queryKeys } from "@/constants/query-keys";
import { hasHikeInProgress } from "@/services/location-task";
import { logger } from "@/services/logger";
import { useQueryClient } from "@tanstack/react-query";
import * as Location from "expo-location";
import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { SCREEN_PADDING } from "@/constants/constants";
import { AppState, Linking, Platform, StyleSheet, View } from "react-native";
import { Icon, IconButton, Text, useTheme } from "react-native-paper";
import { useTranslation } from "react-i18next";

type PermissionPhase = "checking" | "disclosure" | "granted" | "denied";

async function readPermissionPhase(): Promise<PermissionPhase> {
  const { granted } = await Location.getForegroundPermissionsAsync();
  if (!granted) return "disclosure";
  // Play requires the disclosure before the background prompt the recording raises on Android. keep-comment: store policy
  if (Platform.OS !== "android") return "granted";
  if (await hasHikeInProgress()) return "granted";
  const background = await Location.getBackgroundPermissionsAsync();
  return background.granted ? "granted" : "disclosure";
}

export default function CreateHikeScreen() {
  const theme = useTheme();
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const [phase, setPhase] = useState<PermissionPhase>("checking");
  // keep-comment: false once the OS stops prompting; then only the settings app can grant it
  const [canAskAgain, setCanAskAgain] = useState(true);
  const [showInfo, setShowInfo] = useState(false);

  // keep-comment: only reads, never prompts, so Play's disclosure can come first
  useEffect(() => {
    readPermissionPhase()
      .then(setPhase)
      .catch((error: unknown) => {
        logger.warn("Reading location permission failed", { errorMessage: String(error) });
        setPhase("disclosure");
      });
  }, []);

  // keep-comment: the shared location query misses an in-app grant and would keep the Borås fallback app-wide
  const markGranted = useCallback(() => {
    setPhase("granted");
    void queryClient.invalidateQueries({ queryKey: queryKeys.location.user });
  }, [queryClient]);

  const handleContinue = async () => {
    const { granted, canAskAgain: mayRetry } = await Location.requestForegroundPermissionsAsync();
    setCanAskAgain(mayRetry);
    if (granted) markGranted();
    else setPhase("denied");
  };

  const handleOpenSettings = () => {
    Linking.openSettings().catch(() => undefined);
  };

  // keep-comment: notices a grant made in the settings app; only while denied, so it is off during a recording
  // keep-comment: never request here: requesting from AppState code livelocks the Android permission dialog
  useEffect(() => {
    if (phase !== "denied") return;

    const subscription = AppState.addEventListener("change", (next) => {
      if (next !== "active") return;
      Location.getForegroundPermissionsAsync()
        .then(({ granted, canAskAgain: mayRetry }) => {
          setCanAskAgain(mayRetry);
          if (granted) markGranted();
        })
        .catch((error: unknown) => logger.warn("Reading location permission failed", { errorMessage: String(error) }));
    });

    return () => subscription.remove();
  }, [phase, markGranted]);

  if (phase === "checking") {
    return <LoadingIndicator />;
  }

  if (phase === "disclosure") {
    return (
      <LocationDisclosureDialog
        visible
        onContinue={handleContinue}
        onDecline={() => (router.canGoBack() ? router.back() : setPhase("denied"))}
      />
    );
  }

  if (phase === "denied") {
    return (
      <View testID="create-hike-denied" style={[s.screen, { backgroundColor: theme.colors.background }]}>
        <ScreenHeader />
        <View style={s.deniedContent}>
          <View
            testID="create-hike-denied-icon"
            style={[s.deniedIcon, { backgroundColor: theme.colors.secondaryContainer }]}
          >
            <Icon source="map-marker-off-outline" size={40} color={theme.colors.onSecondaryContainer} />
          </View>
          <Heading style={s.deniedTitle}>{t("createHike.permissionDeniedTitle")}</Heading>
          <Text variant="bodyMedium" style={[s.deniedBody, { color: theme.colors.onSurfaceVariant }]}>
            {t("createHike.locationRequired")}
          </Text>
          {canAskAgain ? (
            <AppButton
              testID="location-permission-retry"
              mode="contained"
              style={s.deniedButton}
              onPress={handleContinue}
            >
              {t("createHike.permissionRetry")}
            </AppButton>
          ) : (
            <>
              <Text variant="bodySmall" style={[s.deniedBody, { color: theme.colors.onSurfaceVariant }]}>
                {t("createHike.permissionSettingsHint")}
              </Text>
              <AppButton
                testID="location-permission-settings"
                mode="contained"
                style={s.deniedButton}
                onPress={handleOpenSettings}
              >
                {t("createHike.bgPermissionOpenSettings")}
              </AppButton>
            </>
          )}
        </View>
      </View>
    );
  }

  return (
    <View testID="create-hike-screen" style={[s.screen, { backgroundColor: theme.colors.background }]}>
      <ScreenHeader
        testID="create-hike-header"
        title={t("createHike.title")}
        actions={
          <IconButton
            testID="create-hike-info"
            icon="information-outline"
            size={24}
            iconColor={theme.colors.onBackground}
            style={s.infoButton}
            accessibilityLabel={t("createHike.infoTitle")}
            onPress={() => setShowInfo(true)}
          />
        }
      />
      <View testID="create-hike-content" style={s.content}>
        <HikeRecorder />
      </View>

      <RecordingInfoDialog visible={showInfo} onDismiss={() => setShowInfo(false)} />
    </View>
  );
}

const s = StyleSheet.create({
  screen: {
    flex: 1,
    paddingBottom: 20,
  },
  infoButton: {
    margin: 0,
  },
  content: {
    flex: 1,
    paddingHorizontal: SCREEN_PADDING,
  },
  deniedContent: {
    flex: 1,
    paddingHorizontal: SCREEN_PADDING,
    paddingBottom: 60, // optically centered — the header pushes the block low otherwise
    gap: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  deniedIcon: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  deniedTitle: {
    textAlign: "center",
  },
  deniedBody: {
    textAlign: "center",
    maxWidth: 320,
    lineHeight: 20,
  },
  deniedButton: {
    marginTop: 8,
  },
});
