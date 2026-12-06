// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import AlertDialog from "@/components/dialog/alert-dialog";
import { useTranslation } from "react-i18next";

// keep-comment: what blocks the action: a trail being walked (by name), or a plain recording
export type RecordingLock =
  { kind: "walkingTrail"; trailName: string; action: "record" | "walkTrail" } | { kind: "recording" };

interface Props {
  lock: RecordingLock | null;
  onDismiss: () => void;
  onOpen: () => void;
}

// keep-comment: one recording at a time: a trail walk blocks a plain recording and another walk, and the other way round
export default function RecordingLockDialog({ lock, onDismiss, onOpen }: Props) {
  const { t } = useTranslation();

  const content =
    lock?.kind === "walkingTrail"
      ? lock.action === "record"
        ? {
            title: t("walkTrail.lockRecordTitle"),
            text: t("walkTrail.lockRecordText", { name: lock.trailName }),
            open: t("walkTrail.toTrail"),
          }
        : {
            title: t("walkTrail.lockOtherTrailTitle", { name: lock.trailName }),
            text: t("walkTrail.lockOtherTrailText"),
            open: t("walkTrail.toTrail"),
          }
      : {
          title: t("walkTrail.lockRecordingTitle"),
          text: t("walkTrail.lockRecordingText"),
          open: t("walkTrail.toRecording"),
        };

  return (
    <AlertDialog
      testID="recording-lock-dialog"
      visible={lock !== null}
      onDismiss={onDismiss}
      title={content.title}
      infoText={[content.text]}
      icon={lock?.kind === "recording" ? "record-circle-outline" : "walk"}
      confirmText={content.open}
      onConfirm={onOpen}
      cancelText={t("common.ok")}
    />
  );
}
