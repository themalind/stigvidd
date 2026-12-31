// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import CelebrationDialog, { CelebrationText } from "@/components/dialog/celebration-dialog";
import SaveHikeModal from "@/components/hike/recorder/save-hike-modal";
import { ActiveHike } from "@/data/types";
import { useIsAppVisible } from "@/hooks/useIsAppVisible";
import { dismissTrailEndNotification } from "@/services/trail-end-notification";
import { formatWalkedKm } from "@/utils/format/format-distance";
import { formatTotalDuration } from "@/utils/hike-stats";
import { useIsFocused } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import TrailPicture from "./trail-picture";
import WalkStat from "./walk-stat";

interface Props {
  trailName: string;
  path: GeoJSON.Position[];
  hike: ActiveHike;
  // keep-comment: the walk's time without its pauses
  activeMs: number;
  // keep-comment: leaves the paused walk with its own buttons beneath
  onClose: () => void;
  onKeepWalking: () => void;
  onSaved: () => void;
}

// keep-comment: a walk that stopped at the end of its trail; it promises no badge, since only the server decides that the trail is done
export default function TrailWalkFinish({ trailName, path, hike, activeMs, onClose, onKeepWalking, onSaved }: Props) {
  const { t } = useTranslation();
  // keep-comment: the screen stays mounted in its tab and in the pocket, where the dialog would open over another tab or unseen
  const isFocused = useIsFocused();
  const isAppVisible = useIsAppVisible();
  const isInView = isFocused && isAppVisible;
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isInView) void dismissTrailEndNotification();
  }, [isInView]);

  return (
    <>
      {isInView && !saving && (
        <CelebrationDialog
          testID="trail-walk-finish"
          hero={<TrailPicture path={path} />}
          confetti="big"
          seeMore={{ label: t("walkTrail.saveWalk"), onPress: () => setSaving(true) }}
          doneLabel={t("walkTrail.keepWalking")}
          onDone={onKeepWalking}
          onDismiss={onClose}
        >
          <CelebrationText>{t("walkTrail.finishText", { name: trailName })}</CelebrationText>
          <View style={s.stats}>
            <WalkStat large label={t("walkTrail.walkedLabel")} value={formatWalkedKm(hike.totalDistance)} />
            <WalkStat large label={t("walkTrail.timeLabel")} value={formatTotalDuration(activeMs)} />
          </View>
        </CelebrationDialog>
      )}
      <SaveHikeModal visible={saving} onDismiss={onClose} onSaveSuccess={onSaved} hike={hike} />
    </>
  );
}

const s = StyleSheet.create({
  stats: {
    flexDirection: "row",
  },
});
