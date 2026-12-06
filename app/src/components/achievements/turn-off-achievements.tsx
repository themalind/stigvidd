// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import AchievementsOffDialog from "@/components/achievements/achievements-off-dialog";
import { useAchievementSettings } from "@/hooks/achievements/useAchievementSettings";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet } from "react-native";
import { Text, useTheme } from "react-native-paper";

interface Props {
  // keep-comment: achievements are off, kept or deleted
  onTurnedOff: () => void;
}

// keep-comment: a quiet red text button that asks before turning off, with keep, delete and cancel
export default function TurnOffAchievements({ onTurnedOff }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { setEnabled, deleteAll } = useAchievementSettings();
  const [dialogVisible, setDialogVisible] = useState(false);
  const busy = setEnabled.isPending || deleteAll.isPending;

  function turnOff() {
    setDialogVisible(false);
    setEnabled.mutate(false, { onSuccess: onTurnedOff });
  }

  function turnOffAndDelete() {
    setDialogVisible(false);
    deleteAll.mutate(undefined, { onSuccess: onTurnedOff });
  }

  return (
    <>
      <Pressable
        testID="achievements-turn-off"
        hitSlop={12}
        disabled={busy}
        onPress={() => setDialogVisible(true)}
        accessibilityRole="button"
        style={s.button}
      >
        <Text style={{ color: theme.colors.error }}>{t("achievements.turnOff")}</Text>
      </Pressable>
      <AchievementsOffDialog
        visible={dialogVisible}
        onDismiss={() => setDialogVisible(false)}
        onTurnOff={turnOff}
        onTurnOffAndDelete={turnOffAndDelete}
      />
    </>
  );
}

const s = StyleSheet.create({
  button: {
    alignSelf: "center",
    paddingVertical: 12,
  },
});
