// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import AlertDialog from "@/components/dialog/alert-dialog";
import { BORDER_RADIUS } from "@/constants/constants";
import { ActiveHike } from "@/data/types";
import { dismissRecordingInfo, shouldShowRecordingInfo } from "@/services/location-task";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import { Text, useTheme } from "react-native-paper";
import RecordingInfoDialog from "./recording-info-dialog";
import SaveHikeModal from "./save-hike-modal";

interface Props {
  hike: ActiveHike;
  isTracking: boolean;
  hasData: boolean;
  startLabel: string;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onReset: () => Promise<void>;
}

// keep-comment: start, pause, resume, cancel and save, shared by the recorder and a trail walk in the follow view
export default function RecordingControls({
  hike,
  isTracking,
  hasData,
  startLabel,
  onStart,
  onPause,
  onResume,
  onReset,
}: Props) {
  const theme = useTheme();
  const { t } = useTranslation();
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [showStartInfo, setShowStartInfo] = useState(false);

  const handleStartPress = async () => {
    if (await shouldShowRecordingInfo()) {
      setShowStartInfo(true);
      return;
    }
    onStart();
  };

  const handleConfirmStart = async (dontShowAgain: boolean) => {
    setShowStartInfo(false);
    if (dontShowAgain) await dismissRecordingInfo();
    onStart();
  };

  return (
    <>
      <View style={s.actions}>
        {isTracking ? (
          <Pressable
            testID="recorder-pause"
            accessibilityRole="button"
            style={[s.actionButton, { backgroundColor: theme.colors.surface }]}
            onPress={onPause}
          >
            <Ionicons name="pause" size={28} color={theme.colors.onSurface} />
            <Text style={s.buttonText}>{t("createHike.pause")}</Text>
          </Pressable>
        ) : !hasData ? (
          <Pressable
            testID="recorder-start"
            accessibilityRole="button"
            style={[s.actionButton, { backgroundColor: theme.colors.primary }]}
            onPress={handleStartPress}
          >
            <MaterialIcons name="hiking" size={28} color={theme.colors.onPrimary} />
            <Text style={[s.buttonText, { color: theme.colors.onPrimary }]}>{startLabel}</Text>
          </Pressable>
        ) : (
          <>
            <Pressable
              testID="recorder-reset"
              accessibilityRole="button"
              style={[s.actionButton, { backgroundColor: theme.colors.outlineVariant }]}
              onPress={() => setShowDeleteDialog(true)}
            >
              <MaterialIcons name="close" size={28} color={theme.colors.error} />
              <Text style={s.buttonText}>{t("createHike.reset")}</Text>
            </Pressable>
            <Pressable
              testID="recorder-save"
              accessibilityRole="button"
              style={[s.actionButton, { backgroundColor: theme.colors.primary }]}
              onPress={() => setShowSaveModal(true)}
            >
              <MaterialIcons name="save" size={28} color={theme.colors.onPrimary} />
              <Text style={[s.buttonText, { color: theme.colors.onPrimary }]}>{t("common.save")}</Text>
            </Pressable>
            <Pressable
              testID="recorder-resume"
              accessibilityRole="button"
              style={[s.actionButton, { backgroundColor: theme.colors.outlineVariant }]}
              onPress={onResume}
            >
              <MaterialIcons name="play-arrow" size={28} color={theme.colors.onSurface} />
              <Text style={[s.buttonText, { color: theme.colors.onSurface }]}>{t("createHike.resume")}</Text>
            </Pressable>
          </>
        )}
      </View>

      <AlertDialog
        visible={showDeleteDialog}
        onDismiss={() => setShowDeleteDialog(false)}
        onConfirm={() => {
          void onReset();
          setShowDeleteDialog(false);
        }}
        title={t("createHike.cancelTitle")}
        infoText={[t("createHike.cancelConfirm")]}
        icon="stop-circle-outline"
        tone="danger"
        irreversible
        cancelText={t("createHike.no")}
        confirmText={t("createHike.yes")}
      />

      <SaveHikeModal
        visible={showSaveModal}
        onDismiss={() => setShowSaveModal(false)}
        onSaveSuccess={onReset}
        hike={hike}
      />

      <RecordingInfoDialog
        visible={showStartInfo}
        onDismiss={() => setShowStartInfo(false)}
        onStart={handleConfirmStart}
      />
    </>
  );
}

const s = StyleSheet.create({
  actions: {
    flexDirection: "row",
    gap: 12,
  },
  actionButton: {
    flex: 1,
    flexBasis: 0,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    borderRadius: BORDER_RADIUS,
    gap: 8,
    height: 60,
  },
  buttonText: {
    fontSize: 15,
    fontWeight: "600",
  },
});
