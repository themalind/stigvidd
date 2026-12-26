// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import AchievementsInfo from "@/components/achievements/achievements-info";
import { useAuth } from "@/components/auth/auth-provider";
import RecordingLockDialog, { RecordingLock } from "@/components/dialog/recording-lock-dialog";
import ProgressBar from "@/components/display/progress-bar";
import { BORDER_RADIUS } from "@/constants/constants";
import { TrailStack } from "@/data/types";
import { useTrailProgress } from "@/hooks/achievements/useTrailProgress";
import { useHikeInProgress } from "@/hooks/hike/useHikeInProgress";
import { RECORDER_ROUTE } from "@/hooks/hike/useOpenActiveRecording";
import { useOpenWalkedTrail } from "@/hooks/hike/useOpenWalkedTrail";
import { guardedNavigate } from "@/utils/navigation";
import { TRAIL_STACK_ROUTES } from "@/utils/trail/trail-routes";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { Button, Text, useTheme } from "react-native-paper";

interface Props {
  trail: { identifier: string; name: string };
  stack: TrailStack;
}

// keep-comment: "Gå leden" on the trail page: how much of this lap is walked, and the way into the walk; hidden with achievements off
export default function TrailWalkCard({ trail, stack }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { isAuthenticated } = useAuth();
  const { enabled, progressQuery } = useTrailProgress(trail.identifier);
  const inProgress = useHikeInProgress(isAuthenticated);
  const openWalkedTrail = useOpenWalkedTrail();
  const [lock, setLock] = useState<RecordingLock | null>(null);

  const progress = progressQuery.data;
  // keep-comment: what the button does depends on the recording in progress, so it waits for that to be read
  if (!enabled || !progress || inProgress === undefined) return null;

  const walkingThis = inProgress?.trail?.identifier === trail.identifier ? inProgress.trail : undefined;
  const percent = Math.floor(progress.coveragePercent);
  const started = progress.coveragePercent > 0;

  const label = walkingThis
    ? t("walkTrail.toTrail")
    : started
      ? t("walkTrail.continue")
      : progress.timesCompleted > 0
        ? t("walkTrail.again")
        : t("walkTrail.start");

  const text = walkingThis
    ? t("walkTrail.walkingNow")
    : started
      ? t("walkTrail.walked", { percent })
      : progress.timesCompleted > 0
        ? t("walkTrail.completed", { count: progress.timesCompleted })
        : t("walkTrail.intro");

  const press = () => {
    if (walkingThis) {
      void openWalkedTrail(walkingThis);
      return;
    }
    if (inProgress) {
      setLock(
        inProgress.trail
          ? { kind: "walkingTrail", trailName: inProgress.trail.name, action: "walkTrail" }
          : { kind: "recording" },
      );
      return;
    }
    guardedNavigate(() =>
      router.navigate({
        pathname: TRAIL_STACK_ROUTES[stack].follow,
        params: { identifier: trail.identifier },
      }),
    );
  };

  const openLocked = () => {
    setLock(null);
    if (inProgress?.trail) void openWalkedTrail(inProgress.trail);
    else guardedNavigate(() => router.navigate(RECORDER_ROUTE, { withAnchor: true }));
  };

  return (
    <View testID="trail-walk-card" style={[s.card, { backgroundColor: theme.colors.surface }]}>
      <View style={s.header}>
        <MaterialCommunityIcons name="medal-outline" size={24} color={theme.colors.primary} />
        <View style={s.titles}>
          <Text style={[s.belongsTo, { color: theme.colors.onSurfaceVariant }]}>{t("achievements.pageTitle")}</Text>
          <Text style={s.title}>{t("walkTrail.cardTitle")}</Text>
        </View>
        {started && !walkingThis && (
          <Text style={[s.percent, { color: theme.colors.primary }]}>{t("walkTrail.percent", { percent })}</Text>
        )}
        <AchievementsInfo />
      </View>
      {started && !walkingThis && <ProgressBar progress={progress.coveragePercent / 100} />}
      <Text style={[s.text, { color: theme.colors.onSurfaceVariant }]}>{text}</Text>
      {started && progress.timesCompleted > 0 && !walkingThis && (
        <Text style={[s.text, { color: theme.colors.onSurfaceVariant }]}>
          {t("walkTrail.completed", { count: progress.timesCompleted })}
        </Text>
      )}
      <Button testID="trail-walk-button" mode="contained" onPress={press} style={s.button}>
        {label}
      </Button>
      <RecordingLockDialog lock={lock} onDismiss={() => setLock(null)} onOpen={openLocked} />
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
  titles: {
    flex: 1,
  },
  belongsTo: {
    fontSize: 12,
    lineHeight: 16,
  },
  title: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
  },
  percent: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
  },
  text: {
    fontSize: 14,
    lineHeight: 20,
  },
  button: {
    borderRadius: BORDER_RADIUS,
  },
});
