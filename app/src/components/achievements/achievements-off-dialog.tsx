// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import DialogFrame from "@/components/dialog/dialog-frame";
import { DialogText } from "@/components/dialog/dialog-section";
import { useTranslation } from "react-i18next";

interface Props {
  visible: boolean;
  onDismiss: () => void;
  onTurnOff: () => void;
  onTurnOffAndDelete: () => void;
}

export default function AchievementsOffDialog({ visible, onDismiss, onTurnOff, onTurnOffAndDelete }: Props) {
  const { t } = useTranslation();

  return (
    <DialogFrame
      testID="achievements-off-dialog"
      visible={visible}
      onDismiss={onDismiss}
      title={t("achievements.offDialogTitle")}
      actions={[
        { label: t("achievements.turnOff"), onPress: onTurnOff, testID: "achievements-off-dialog-turn-off" },
        {
          label: t("achievements.turnOffAndDelete"),
          onPress: onTurnOffAndDelete,
          variant: "dangerText",
          testID: "achievements-off-dialog-delete",
        },
        { label: t("common.cancel"), onPress: onDismiss, variant: "text", testID: "achievements-off-dialog-cancel" },
      ]}
    >
      <DialogText>{t("achievements.offDialogText")}</DialogText>
      <DialogText>{t("achievements.offDialogDeleteText")}</DialogText>
    </DialogFrame>
  );
}
