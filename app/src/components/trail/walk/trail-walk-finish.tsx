// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { ownTrailColors } from "@/components/achievements/own-trail/own-trail-colors";
import CelebrationDialog from "@/components/dialog/celebration-dialog";
import SaveHikeModal from "@/components/hike/recorder/save-hike-modal";
import { ActiveHike } from "@/data/types";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useIsFocused } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet } from "react-native";
import { Text, useTheme } from "react-native-paper";

interface Props {
  trailName: string;
  hike: ActiveHike;
  onKeepWalking: () => void;
  onSaved: () => void;
}

// keep-comment: a walk that stopped at the end of its trail; it promises no badge, since only the server decides that the trail is done
export default function TrailWalkFinish({ trailName, hike, onKeepWalking, onSaved }: Props) {
  const { t } = useTranslation();
  const colors = ownTrailColors(useTheme());
  // keep-comment: the screen stays mounted in its tab, and the dialog would open over another tab
  const focused = useIsFocused();
  // keep-comment: closed leaves the paused walk with its own buttons beneath
  const [step, setStep] = useState<"celebrate" | "save" | "closed">("celebrate");
  const close = () => setStep("closed");

  return (
    <>
      {focused && step === "celebrate" && (
        <CelebrationDialog
          testID="trail-walk-finish"
          title={t("walkTrail.finishTitle")}
          colors={colors}
          confetti="big"
          seeMore={{ label: t("walkTrail.saveWalk"), onPress: () => setStep("save") }}
          doneLabel={t("walkTrail.keepWalking")}
          onDone={onKeepWalking}
          onDismiss={close}
        >
          <MaterialCommunityIcons name="check-circle" size={64} color={colors.walked} />
          <Text style={[s.text, { color: colors.text }]}>{t("walkTrail.finishText", { name: trailName })}</Text>
        </CelebrationDialog>
      )}
      <SaveHikeModal visible={step === "save"} onDismiss={close} onSaveSuccess={onSaved} hike={hike} />
    </>
  );
}

const s = StyleSheet.create({
  text: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
});
