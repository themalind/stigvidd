// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { page } from "./page";

const PROFILE_SCREENS = [
  "login",
  "register",
  "verify-email",
  "profile-page",
  "achievements",
  "all-badges",
  "trail/[identifier]",
  "follow/[identifier]",
  "guide",
  "hike/[identifier]",
  "shared-hike/[identifier]",
  "hike-follow/[identifier]",
  "event/[identifier]",
  "board/[identifier]",
  "event-route/[identifier]",
  "event-edit/[identifier]",
  "user/favorites",
  "user/wishlist",
  "user/my-hikes",
  "user/published-hikes",
  "user/create-hike",
  "user/shared-hikes",
  "user/friends",
  "user/friend/[identifier]",
  "theme",
  "privacy",
  "about",
  "guest/settings",
  "guest/theme",
  "guest/privacy",
  "guest/about",
];

// A stand-in for every screen in the profile stack, for tests that render its real layout.
export function profileRoutes() {
  return Object.fromEntries(PROFILE_SCREENS.map((name) => [`(tabs)/(profile-stack)/${name}`, page(name)]));
}
