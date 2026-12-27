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
import { Fragment, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import { ActivityIndicator, Text, useTheme } from "react-native-paper";
import RecordingInfoDialog from "./recording-info-dialog";
import SaveHikeModal from "./save-hike-modal";

// keep-comment: three buttons share a narrow row, so a large font size shrinks their text instead of cutting it
const ONE_LINE = { numberOfLines: 1, adjustsFontSizeToFit: true } as const;

interface Props {
  hike: ActiveHike;
  isTracking: boolean;
  hasData: boolean;
  startLabel: string;
  startBusy?: boolean;
  // keep-comment: lower buttons, a lone one only as wide as its text, for a screen that is mostly map
  slim?: boolean;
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
  startBusy = false,
  slim = false,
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

  const height = slim ? 44 : 60;
  const iconSize = slim ? 22 : 28;
  const lone = slim ? s.ownWidth : s.sharedWidth;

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
            style={[s.actionButton, lone, { height, backgroundColor: theme.colors.surface }]}
            onPress={onPause}
          >
            <Ionicons name="pause" size={iconSize} color={theme.colors.onSurface} />
            <Text style={s.buttonText}>{t("createHike.pause")}</Text>
          </Pressable>
        ) : !hasData ? (
          <Pressable
            testID="recorder-start"
            accessibilityRole="button"
            style={[s.actionButton, lone, { height, backgroundColor: theme.colors.primary }]}
            disabled={startBusy}
            onPress={handleStartPress}
          >
            {startBusy ? (
              <ActivityIndicator size="small" color={theme.colors.onPrimary} />
            ) : (
              <MaterialIcons name="hiking" size={iconSize} color={theme.colors.onPrimary} />
            )}
            <Text style={[s.buttonText, { color: theme.colors.onPrimary }]}>{startLabel}</Text>
          </Pressable>
        ) : (
          // keep-comment: the key gives these views of their own; a reused pause button keeps its width
          <Fragment key="paused">
            <Pressable
              testID="recorder-reset"
              accessibilityRole="button"
              style={[s.actionButton, s.sharedWidth, { height, backgroundColor: theme.colors.outlineVariant }]}
              onPress={() => setShowDeleteDialog(true)}
            >
              <MaterialIcons name="close" size={iconSize} color={theme.colors.error} />
              <Text {...ONE_LINE} style={s.buttonText}>
                {t("createHike.reset")}
              </Text>
            </Pressable>
            <Pressable
              testID="recorder-save"
              accessibilityRole="button"
              style={[s.actionButton, s.sharedWidth, { height, backgroundColor: theme.colors.primary }]}
              onPress={() => setShowSaveModal(true)}
            >
              <MaterialIcons name="save" size={iconSize} color={theme.colors.onPrimary} />
              <Text {...ONE_LINE} style={[s.buttonText, { color: theme.colors.onPrimary }]}>
                {t("common.save")}
              </Text>
            </Pressable>
            <Pressable
              testID="recorder-resume"
              accessibilityRole="button"
              style={[s.actionButton, s.sharedWidth, { height, backgroundColor: theme.colors.outlineVariant }]}
              onPress={onResume}
            >
              <MaterialIcons name="play-arrow" size={iconSize} color={theme.colors.onSurface} />
              <Text {...ONE_LINE} style={[s.buttonText, { color: theme.colors.onSurface }]}>
                {t("createHike.resume")}
              </Text>
            </Pressable>
          </Fragment>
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
    justifyContent: "center",
    gap: 12,
  },
  sharedWidth: {
    flex: 1,
    flexBasis: 0,
  },
  ownWidth: {
    paddingHorizontal: 20,
  },
  actionButton: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    borderRadius: BORDER_RADIUS,
    gap: 8,
  },
  buttonText: {
    flexShrink: 1,
    fontSize: 15,
    fontWeight: "600",
  },
});
