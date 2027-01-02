// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import AppButton from "@/components/display/app-button";
import AchievementsInfo from "@/components/achievements/achievements-info";
import { useAuth } from "@/components/auth/auth-provider";
import RecordingLockDialog, { RecordingLock } from "@/components/dialog/recording-lock-dialog";
import ProgressBar from "@/components/display/progress-bar";
import Heading from "@/components/layout/heading";
import { BORDER_RADIUS } from "@/constants/constants";
import { TrailStack, WalkedRoute } from "@/data/types";
import { useTrailProgress } from "@/hooks/achievements/useTrailProgress";
import { useHikeInProgress } from "@/hooks/hike/useHikeInProgress";
import { RECORDER_ROUTE } from "@/hooks/hike/useOpenActiveRecording";
import { useOpenWalkedTrail } from "@/hooks/hike/useOpenWalkedTrail";
import { guardedNavigate } from "@/utils/navigation";
import { routesOf } from "@/utils/trail/trail-routes";
import { walkedKind } from "@/utils/trail/walked-kind";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { Text, useTheme } from "react-native-paper";

interface Props {
  trail: WalkedRoute & { name: string };
  stack: TrailStack;
}

// keep-comment: "Gå leden" on the trail page: how much of this lap is walked, and the way into the walk; hidden with achievements off
export default function TrailWalkCard({ trail, stack }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { isAuthenticated } = useAuth();
  const { enabled, progressQuery } = useTrailProgress(trail);
  const inProgress = useHikeInProgress(isAuthenticated);
  const openWalkedTrail = useOpenWalkedTrail();
  const [lock, setLock] = useState<RecordingLock | null>(null);

  const progress = progressQuery.data;
  // keep-comment: what the button does depends on the recording in progress, so it waits for that to be read
  if (!enabled || !progress || inProgress === undefined) return null;

  const walkingThis = inProgress?.trail?.identifier === trail.identifier ? inProgress.trail : undefined;
  const kind = walkedKind(trail);
  const percent = Math.floor(progress.coveragePercent);
  const started = progress.coveragePercent > 0;

  const label = walkingThis
    ? t("walkTrail.toTrail")
    : started
      ? t("walkTrail.continue")
      : progress.timesCompleted > 0
        ? t("walkTrail.again")
        : t("walkTrail.begin");

  const text = walkingThis
    ? t("walkTrail.walkingNow", kind)
    : started
      ? t("walkTrail.walked", { percent, ...kind })
      : progress.timesCompleted > 0
        ? t("walkTrail.completed", { count: progress.timesCompleted, ...kind })
        : t("walkTrail.counts");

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
        pathname: routesOf(trail, stack).follow,
        params: {
          identifier: trail.identifier,
          start: "1",
          // keep-comment: the hike's map cannot look them up, as a trail's can
          ...(trail.isSharedHike && { name: trail.name, shared: "1" }),
        },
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
      <View style={s.row}>
        <MaterialCommunityIcons name="medal-outline" size={24} color={theme.colors.primary} />
        <View style={s.texts}>
          <View style={s.heading}>
            <Heading>{t("walkTrail.cardTitle", kind)}</Heading>
            <AchievementsInfo />
          </View>
          <Text style={[s.text, { color: theme.colors.onSurfaceVariant }]}>{text}</Text>
        </View>
        <AppButton slim testID="trail-walk-button" mode="contained" onPress={press}>
          {label}
        </AppButton>
      </View>
      {started && !walkingThis && <ProgressBar progress={progress.coveragePercent / 100} />}
      <RecordingLockDialog lock={lock} onDismiss={() => setLock(null)} onOpen={openLocked} />
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    gap: 10,
    padding: 12,
    borderRadius: BORDER_RADIUS,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  texts: {
    flex: 1,
    gap: 2,
  },
  heading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  text: {
    fontSize: 12,
    lineHeight: 16,
  },
});
