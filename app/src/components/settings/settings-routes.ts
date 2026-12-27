// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

export const PROFILE_SETTINGS_ROUTES = {
  theme: "/(tabs)/(profile-stack)/theme",
  privacy: "/(tabs)/(profile-stack)/privacy",
  about: "/(tabs)/(profile-stack)/about",
} as const;

// The copies a signed-out user may open.
export const GUEST_SETTINGS_ROUTES = {
  theme: "/(tabs)/(profile-stack)/guest/theme",
  privacy: "/(tabs)/(profile-stack)/guest/privacy",
  about: "/(tabs)/(profile-stack)/guest/about",
} as const;

export type SettingsRoutes = typeof PROFILE_SETTINGS_ROUTES | typeof GUEST_SETTINGS_ROUTES;
