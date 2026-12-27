// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import type { SettingsRoutes } from "@/components/settings/settings-routes";
import ProfileMenuItem from "@/components/user/profile-page/profile-menu-item";
import { useThemeChoice } from "@/hooks/theme/useThemeChoice";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { useTheme } from "react-native-paper";

export default function SettingsMenu({ routes }: { routes: SettingsRoutes }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const { choice } = useThemeChoice();

  return (
    <>
      <ProfileMenuItem
        testID="settings-theme"
        text={t("settings.theme")}
        value={t(choice === "auto" ? "themes.system" : `themes.${choice}`)}
        route={routes.theme}
        icon={<MaterialCommunityIcons name="theme-light-dark" size={30} color={theme.colors.onSurfaceVariant} />}
      />
      <ProfileMenuItem
        testID="settings-privacy"
        text={t("settings.privacy")}
        route={routes.privacy}
        icon={<MaterialCommunityIcons name="shield-account" size={30} color={theme.colors.onSurfaceVariant} />}
      />
      <ProfileMenuItem
        testID="settings-about"
        text={t("settings.about")}
        route={routes.about}
        icon={<MaterialCommunityIcons name="cellphone-information" size={30} color={theme.colors.onSurfaceVariant} />}
      />
    </>
  );
}
