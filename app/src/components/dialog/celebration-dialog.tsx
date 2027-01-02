// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import DialogFrame from "@/components/dialog/dialog-frame";
import Confetti, { ConfettiSize } from "@/components/display/confetti";
import { useCheer } from "@/hooks/useCheer";
import { Point } from "@/utils/achievements/winding-path";
import { ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { Portal, Text, useTheme } from "react-native-paper";

interface Props {
  // keep-comment: a random cheer unless given
  title?: string;
  // keep-comment: a picture above the title, on a PictureBand
  hero?: ReactNode;
  // keep-comment: null until the moment to celebrate has come
  confetti: ConfettiSize | null;
  seeMore?: { label: string; onPress: () => void };
  // keep-comment: "Done" unless given
  doneLabel?: string;
  // keep-comment: also on a tap outside and the back button
  onDone: () => void;
  children: ReactNode;
  testID: string;
}

// keep-comment: a dialog with confetti shot from the icon beside its title, for something the user has achieved; shown while it is mounted
export default function CelebrationDialog({
  title,
  hero,
  confetti,
  seeMore,
  doneLabel,
  onDone,
  children,
  testID,
}: Props) {
  const { t } = useTranslation();
  const cheer = useCheer();
  const [cannon, setCannon] = useState<Point>();

  return (
    <>
      <DialogFrame
        testID={testID}
        visible
        onDismiss={onDone}
        title={title ?? cheer}
        icon="party-popper"
        largeTitle
        // keep-comment: the first place only, so a later layout does not move confetti in the air
        onIconPlaced={(middle) => setCannon((placed) => placed ?? middle)}
        hero={hero}
        actions={[
          ...(seeMore ? [{ ...seeMore, testID: `${testID}-see-more` }] : []),
          {
            label: doneLabel ?? t("celebration.done"),
            onPress: onDone,
            variant: seeMore ? ("text" as const) : undefined,
            testID: `${testID}-done`,
          },
        ]}
      >
        <View style={s.body}>{children}</View>
      </DialogFrame>
      {confetti && cannon && (
        <Portal>
          <Confetti size={confetti} from={cannon} />
        </Portal>
      )}
    </>
  );
}

// keep-comment: what is celebrated, such as the badge's name
export function CelebrationName({ children, testID }: { children: ReactNode; testID?: string }) {
  return (
    <Text testID={testID} style={s.name}>
      {children}
    </Text>
  );
}

export function CelebrationText({ children, testID }: { children: ReactNode; testID?: string }) {
  const { colors } = useTheme();
  return (
    <Text testID={testID} style={[s.text, { color: colors.onSurfaceVariant }]}>
      {children}
    </Text>
  );
}

const s = StyleSheet.create({
  body: {
    alignItems: "center",
    gap: 12,
  },
  name: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 20,
    lineHeight: 26,
    textAlign: "center",
  },
  text: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
});
