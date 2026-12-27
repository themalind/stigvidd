// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import ScreenHeader from "@/components/layout/screen-header";
import TabScreen from "@/components/layout/tab-screen";
import SettingsMenu from "@/components/settings/settings-menu";
import { GUEST_SETTINGS_ROUTES } from "@/components/settings/settings-routes";
import { SCREEN_PADDING } from "@/constants/constants";
import { useTranslation } from "react-i18next";
import { StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// For someone signed out; signed in, the same rows are on the profile page.
export default function SettingsScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  return (
    <TabScreen
      testID="settings-screen"
      header={<ScreenHeader title={t("settings.title")} />}
      contentContainerStyle={[s.content, { paddingBottom: insets.bottom + 32 }]}
    >
      <SettingsMenu routes={GUEST_SETTINGS_ROUTES} />
    </TabScreen>
  );
}

const s = StyleSheet.create({
  content: { paddingHorizontal: SCREEN_PADDING, paddingTop: 8, gap: 10 },
});
