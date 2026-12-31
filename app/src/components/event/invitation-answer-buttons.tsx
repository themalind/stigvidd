// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import AppButton from "@/components/display/app-button";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";

type Props = {
  busy: boolean;
  onAccept: () => void;
  onDecline: () => void;
};

export default function InvitationAnswerButtons({ busy, onAccept, onDecline }: Props) {
  const { t } = useTranslation();

  return (
    <View style={s.actions}>
      <AppButton slim testID="invitation-decline" mode="text" disabled={busy} onPress={onDecline}>
        {t("events.decline")}
      </AppButton>
      <AppButton slim testID="invitation-accept" mode="contained" disabled={busy} onPress={onAccept}>
        {t("events.accept")}
      </AppButton>
    </View>
  );
}

const s = StyleSheet.create({
  actions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 8,
  },
});
