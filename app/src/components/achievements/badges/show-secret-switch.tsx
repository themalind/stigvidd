// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import SwitchRow from "@/components/filter/switch-row";
import { BORDER_RADIUS } from "@/constants/constants";
import { useAchievementSettings } from "@/hooks/achievements/useAchievementSettings";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";

// keep-comment: "Visa hemliga märken", saved on the user
export default function ShowSecretSwitch() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { settingsQuery, setShowSecret } = useAchievementSettings();
  if (!settingsQuery.data) return null;

  // keep-comment: what was just chosen while it is being saved, so the switch does not jump back
  const shown = setShowSecret.isPending ? setShowSecret.variables : settingsQuery.data.showSecret;

  return (
    <View style={[s.card, { backgroundColor: theme.colors.surface }]}>
      <SwitchRow
        testID="show-secret-switch"
        label={t("badges.showSecret")}
        hint={t("badges.showSecretHint")}
        value={shown}
        onValueChange={(value) => setShowSecret.mutate(value)}
      />
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: BORDER_RADIUS,
  },
});
