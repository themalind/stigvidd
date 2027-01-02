// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { userAtom } from "@/atoms/auth-atoms";
import { useHikeInProgress } from "@/hooks/hike/useHikeInProgress";
import { RECORDER_PATH, RECORDER_ROUTE } from "@/hooks/hike/useOpenActiveRecording";
import { useStoreTrailGoal } from "@/hooks/trail/useStoreTrailGoal";
import { formatWalkedKm } from "@/utils/format/format-distance";
import { isOwnWalk } from "@/utils/geo/recorded-walk";
import { isWalkedTrailFollow } from "@/utils/trail/trail-routes";
import { MaterialIcons } from "@expo/vector-icons";
import { router, usePathname, useSegments } from "expo-router";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import { Text, useTheme } from "react-native-paper";
import TrailWalkBar from "./trail-walk-bar";

type Props = {
  signedIn: boolean;
};

export default function RecordingBar({ signedIn }: Props) {
  const theme = useTheme();
  const { t } = useTranslation();
  const pathname = usePathname();
  const segments = useSegments();
  const inProgress = useHikeInProgress(signedIn);
  const userId = useAtomValue(userAtom)?.id;
  // keep-comment: the goal holds what the signed-in user has covered, so it is not for another user's walk
  const ownRecording = inProgress?.status === "recording" && isOwnWalk(inProgress, userId);
  // keep-comment: here, since the bar is mounted for the whole walk, whichever screen is shown
  useStoreTrailGoal(ownRecording ? inProgress.trail : undefined);

  if (!inProgress || pathname === RECORDER_PATH) return null;

  const { trail, status, distance, walk } = inProgress;
  if (trail) {
    if (isWalkedTrailFollow(trail, pathname, segments)) return null;
    return <TrailWalkBar trail={trail} status={status} distance={distance} walk={walk} />;
  }

  const color = theme.colors.onPrimary;
  const recording = status === "recording";

  return (
    <Pressable
      testID="recording-bar"
      accessibilityRole="button"
      accessibilityLabel={t("createHike.barOpenLabel")}
      onPress={() => router.navigate(RECORDER_ROUTE, { withAnchor: true })}
      style={[s.bar, { backgroundColor: theme.colors.primary }]}
    >
      <MaterialIcons name={recording ? "fiber-manual-record" : "pause"} size={14} color={color} />
      <Text style={[s.status, { color }]}>{t(recording ? "createHike.barRecording" : "createHike.barPaused")}</Text>
      <View style={s.distance}>
        <Text style={{ color }}>{formatWalkedKm(distance)}</Text>
      </View>
      <Text style={[s.status, { color }]}>{t("createHike.barOpen")}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  bar: {
    height: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
  },
  status: {
    fontWeight: "700",
  },
  distance: {
    flex: 1,
  },
});
