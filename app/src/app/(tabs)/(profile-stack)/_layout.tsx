// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { Stack } from "expo-router";
import { useAuth } from "@/components/auth/auth-provider";

export { default as ErrorBoundary } from "@/components/status/route-error-boundary";

// Without it, a notification opening a deep screen leaves nothing beneath it: back leaves the tab and a tab press does nothing (docs/notes/router-push-into-unmounted-tab-has-no-back.md). keep-comment: non-obvious failure it prevents
export const unstable_settings = { anchor: "profile-page" };

export default function ProfileStackLayout() {
  const { isAuthenticated } = useAuth();

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={!isAuthenticated}>
        <Stack.Screen name="login" options={{ animation: "none" }} />
        <Stack.Screen name="register" options={{ animation: "none" }} />
        {/* keep-comment: signed-out side, since it follows registering while the account is still disabled */}
        <Stack.Screen name="verify-email" options={{ animation: "none" }} />
      </Stack.Protected>
      <Stack.Protected guard={isAuthenticated}>
        <Stack.Screen name="profile-page" />
        <Stack.Screen name="about" />
        <Stack.Screen name="achievements" />
        <Stack.Screen name="all-badges" />
        <Stack.Screen name="trail/[identifier]" />
        <Stack.Screen name="follow/[identifier]" />
        <Stack.Screen name="guide" />
        <Stack.Screen name="hike/[identifier]" />
        <Stack.Screen name="shared-hike/[identifier]" />
        <Stack.Screen name="hike-follow/[identifier]" />
        <Stack.Screen name="event/[identifier]" />
        <Stack.Screen name="board/[identifier]" />
        <Stack.Screen name="event-route/[identifier]" />
        <Stack.Screen name="event-edit/[identifier]" />
        <Stack.Screen name="user/favorites" />
        <Stack.Screen name="user/wishlist" />
        <Stack.Screen name="user/my-hikes" />
        <Stack.Screen name="user/published-hikes" />
        <Stack.Screen name="user/create-hike" />
        <Stack.Screen name="user/shared-hikes" />
        <Stack.Screen name="user/friends" />
        <Stack.Screen name="user/friend/[identifier]" />
      </Stack.Protected>
    </Stack>
  );
}
