// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { isAutoSaveHeldAtom } from "@/atoms/hike-atoms";
import AppButton from "@/components/display/app-button";
import AlertDialog from "@/components/dialog/alert-dialog";
import { Trim } from "@/components/hike/trim-hike";
import { BORDER_RADIUS } from "@/constants/constants";
import { ActiveHike } from "@/data/types";
import { useIsSavingHike } from "@/hooks/hike/useSaveHike";
import { dismissRecordingInfo, shouldShowRecordingInfo, stopAutoSave } from "@/services/location-task";
import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import { useSetAtom } from "jotai";
import { Fragment, useEffect, useEffectEvent, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import { ActivityIndicator, Text, useTheme } from "react-native-paper";
import RecordingInfoDialog from "./recording-info-dialog";
import SaveHikeModal from "./save-hike-modal";

// keep-comment: the paused buttons share a narrow row, so a large font size shrinks their text instead of cutting it
const ONE_LINE = { numberOfLines: 1, adjustsFontSizeToFit: true } as const;

interface Discard {
  label: string;
  title: string;
  question: string;
  keepLabel: string;
}

interface Props {
  hike: ActiveHike;
  isTracking: boolean;
  hasData: boolean;
  startLabel: string;
  startBusy?: boolean;
  // keep-comment: lower buttons for a screen that is mostly map: a lone one as wide as its text, the paused ones without icons
  slim?: boolean;
  // keep-comment: moves throwing the recording away out of the row, to a small red text below it
  discard?: Discard;
  saveLabel?: string;
  resumeLabel?: string;
  // keep-comment: saves a recording that has its name already; without it the dialog asks for a name and saves
  onSave?: (trim?: Trim) => void;
  // keep-comment: given, a paused recording can only be thrown away, and this says why
  lockedText?: string;
  // keep-comment: with onSave, asks for a trim first; otherwise it saves at the first press
  trimsFirst?: boolean;
  // keep-comment: given, it starts without a press once it can, and calls this so the caller takes it away
  onAutoStart?: () => void;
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
  discard,
  saveLabel,
  resumeLabel,
  onSave,
  lockedText,
  trimsFirst = false,
  onAutoStart,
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
  // keep-comment: locks the paused buttons; what is recorded meanwhile would be lost when the save lands and resets the recording
  const isSaving = useIsSavingHike();

  const paused = !isTracking && hasData;
  const height = slim ? 44 : 60;
  const iconSize = slim ? 22 : 28;
  const lone = slim ? s.ownWidth : s.sharedWidth;
  const pausedButton = [s.actionButton, s.sharedWidth, { height }, isSaving && s.locked];

  const handleStartPress = () => {
    void shouldShowRecordingInfo().then((showInfo) => {
      if (showInfo) setShowStartInfo(true);
      else onStart();
    });
  };

  const autoStart = useEffectEvent(() => {
    onAutoStart?.();
    handleStartPress();
  });
  const startsNow = onAutoStart !== undefined && !startBusy && !isTracking && !hasData;
  useEffect(() => {
    if (startsNow) autoStart();
  }, [startsNow]);

  const handleConfirmStart = async (dontShowAgain: boolean) => {
    setShowStartInfo(false);
    if (dontShowAgain) await dismissRecordingInfo();
    onStart();
  };

  const setAutoSaveHeld = useSetAtom(isAutoSaveHeldAtom);
  const isDeciding = showSaveModal || showDeleteDialog;
  useEffect(() => {
    if (!isDeciding) return;
    setAutoSaveHeld(true);
    return () => setAutoSaveHeld(false);
  }, [isDeciding, setAutoSaveHeld]);

  const saveTrimmed = async (trim: Trim) => {
    await stopAutoSave();
    setShowSaveModal(false);
    onSave?.(trim);
  };

  const discardRecording = async () => {
    await stopAutoSave();
    setShowDeleteDialog(false);
    await onReset();
  };

  return (
    <>
      <View testID="recorder-controls" style={s.controls}>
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
          ) : lockedText ? (
            <Text style={s.lockedText}>{lockedText}</Text>
          ) : (
            // keep-comment: the key gives these views of their own; a reused pause button keeps its width
            <Fragment key="paused">
              {!discard && (
                <Pressable
                  testID="recorder-reset"
                  accessibilityRole="button"
                  style={[pausedButton, { backgroundColor: theme.colors.outlineVariant }]}
                  disabled={isSaving}
                  onPress={() => setShowDeleteDialog(true)}
                >
                  <MaterialIcons name="close" size={iconSize} color={theme.colors.error} />
                  <Text {...ONE_LINE} style={s.buttonText}>
                    {t("createHike.reset")}
                  </Text>
                </Pressable>
              )}
              <Pressable
                testID="recorder-save"
                accessibilityRole="button"
                style={[pausedButton, { backgroundColor: theme.colors.primary }]}
                disabled={isSaving}
                onPress={() => (onSave && !trimsFirst ? onSave() : setShowSaveModal(true))}
              >
                {!slim && <MaterialIcons name="save" size={iconSize} color={theme.colors.onPrimary} />}
                <Text {...ONE_LINE} style={[s.buttonText, { color: theme.colors.onPrimary }]}>
                  {isSaving ? t("common.saving") : (saveLabel ?? t("common.save"))}
                </Text>
              </Pressable>
              <Pressable
                testID="recorder-resume"
                accessibilityRole="button"
                style={[pausedButton, { backgroundColor: theme.colors.outlineVariant }]}
                disabled={isSaving}
                onPress={onResume}
              >
                {!slim && <MaterialIcons name="play-arrow" size={iconSize} color={theme.colors.onSurface} />}
                <Text {...ONE_LINE} style={[s.buttonText, { color: theme.colors.onSurface }]}>
                  {resumeLabel ?? t("createHike.resume")}
                </Text>
              </Pressable>
            </Fragment>
          )}
        </View>
        {discard && paused && (
          <AppButton
            testID="recorder-discard"
            mode="text"
            textColor={theme.colors.error}
            style={s.discard}
            disabled={isSaving}
            onPress={() => setShowDeleteDialog(true)}
          >
            {discard.label}
          </AppButton>
        )}
      </View>

      <AlertDialog
        visible={showDeleteDialog}
        onDismiss={() => setShowDeleteDialog(false)}
        onConfirm={() => void discardRecording()}
        title={discard?.title ?? t("createHike.cancelTitle")}
        infoText={[discard?.question ?? t("createHike.cancelConfirm")]}
        icon="stop-circle-outline"
        tone="danger"
        irreversible
        cancelText={discard?.keepLabel ?? t("createHike.no")}
        confirmText={discard?.label ?? t("createHike.yes")}
      />

      <SaveHikeModal
        visible={showSaveModal}
        onDismiss={() => setShowSaveModal(false)}
        onSaveSuccess={onReset}
        onSave={onSave && ((trim) => void saveTrimmed(trim))}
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
  controls: {
    gap: 4,
  },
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
  locked: {
    opacity: 0.5,
  },
  discard: {
    alignSelf: "center",
  },
  lockedText: {
    flexShrink: 1,
    textAlign: "center",
  },
  buttonText: {
    flexShrink: 1,
    fontSize: 15,
    fontWeight: "600",
  },
});
