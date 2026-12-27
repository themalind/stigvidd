// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { userThemeAtom } from "@/atoms/user-theme-atom";
import SettingsMenu from "@/components/settings/settings-menu";
import { PROFILE_SETTINGS_ROUTES } from "@/components/settings/settings-routes";
import type { ThemeChoice } from "@/constants/theme";
import { renderWithProviders } from "@/test/render";
import { screen, within } from "@testing-library/react-native";

jest.mock("expo-router", () => ({ router: { navigate: jest.fn() } }));

it.each<[ThemeChoice, string]>([
  ["norrsken", "Norrsken"],
  ["auto", "Följ systemet"],
])("names the theme choice %s on the theme row", async (choice, name) => {
  await renderWithProviders(<SettingsMenu routes={PROFILE_SETTINGS_ROUTES} />, {
    initialAtoms: [[userThemeAtom, choice]],
  });

  expect(within(screen.getByTestId("settings-theme")).getByText(name)).toBeOnTheScreen();
});
