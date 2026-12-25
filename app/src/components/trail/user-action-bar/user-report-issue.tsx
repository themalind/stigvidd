// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import NotAuthenticatedDialog from "@/components/auth/not-authenticated-msg-dialog";
import { MaterialIcons } from "@expo/vector-icons";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import { Text, useTheme } from "react-native-paper";
import TrailObstacleForm from "../obstacle/trail-obstacle-form";
import AccountBannedDialog from "@/components/auth/account-banned-dialog";
import { useCanWrite, WriteBlockedReason } from "@/hooks/auth/useCanWrite";

interface Props {
  trailIdentifier: string;
}

export default function UserReportIssue({ trailIdentifier }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { reason } = useCanWrite();
  const [dialog, setDialog] = useState<"form" | WriteBlockedReason>(null);
  const closeDialog = () => setDialog(null);

  return (
    <View>
      <Pressable
        testID="obstacle-button"
        accessibilityRole="button"
        onPress={() => setDialog(reason ?? "form")}
        style={s.pressable}
      >
        <MaterialIcons name="warning-amber" size={30} color={theme.colors.onSurface} />
        <Text style={[s.text, { color: theme.colors.onSurface }]}>{t("obstacle.report")}</Text>
      </Pressable>
      <TrailObstacleForm trailIdentifier={trailIdentifier} visible={dialog === "form"} onDismiss={closeDialog} />
      <AccountBannedDialog visible={dialog === "banned"} onDismiss={closeDialog} />
      <NotAuthenticatedDialog
        visible={dialog === "unauthenticated"}
        onDissmiss={closeDialog}
        infoMessage={t("userActions.notAuthReport")}
      />
    </View>
  );
}

const s = StyleSheet.create({
  pressable: {
    alignItems: "center",
    justifyContent: "center",
  },
  text: {
    fontSize: 12,
  },
});
