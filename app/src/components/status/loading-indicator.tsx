// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { useTranslation } from "react-i18next";
import { View, ActivityIndicator, StyleSheet } from "react-native";
import { useTheme } from "react-native-paper";

export default function LoadingIndicator() {
  const theme = useTheme();
  const { t } = useTranslation();
  return (
    <View style={[s.loading, { backgroundColor: theme.colors.background }]}>
      <ActivityIndicator
        size="large"
        animating={true}
        color={theme.colors.primary}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={t("common.loading")}
      />
    </View>
  );
}

const s = StyleSheet.create({
  loading: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
});
