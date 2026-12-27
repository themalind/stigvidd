// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import DialogFrame, { DialogColors } from "@/components/dialog/dialog-frame";
import Confetti, { ConfettiSize } from "@/components/display/confetti";
import { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { Portal } from "react-native-paper";

interface Props {
  title: string;
  colors: DialogColors;
  // keep-comment: null until the moment to celebrate has come
  confetti: ConfettiSize | null;
  seeMore: { label: string; onPress: () => void };
  doneLabel?: string;
  onDone: () => void;
  // keep-comment: closed by a tap outside or the back button; the same as done unless given
  onDismiss?: () => void;
  children: ReactNode;
  testID: string;
}

// keep-comment: a coloured dialog with confetti over it, for something the user has achieved; shown while it is mounted
export default function CelebrationDialog({
  title,
  colors,
  confetti,
  seeMore,
  doneLabel,
  onDone,
  onDismiss = onDone,
  children,
  testID,
}: Props) {
  const { t } = useTranslation();

  return (
    <>
      <DialogFrame
        testID={testID}
        visible
        onDismiss={onDismiss}
        title={title}
        colors={colors}
        actions={[
          { ...seeMore, testID: `${testID}-see-more` },
          { label: doneLabel ?? t("celebration.done"), onPress: onDone, variant: "text", testID: `${testID}-done` },
        ]}
      >
        <View style={s.body}>{children}</View>
      </DialogFrame>
      {confetti && (
        <Portal>
          <Confetti size={confetti} />
        </Portal>
      )}
    </>
  );
}

const s = StyleSheet.create({
  body: {
    alignItems: "center",
    gap: 12,
  },
});
