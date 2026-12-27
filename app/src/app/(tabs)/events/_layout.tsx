// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { useTabStackOptions } from "@/hooks/useTabStackOptions";
import { Stack } from "expo-router";

export { default as ErrorBoundary } from "@/components/status/route-error-boundary";

// A pushed event opens with the list beneath it. keep-comment: why the anchor exists (docs/notes/router-push-into-unmounted-tab-has-no-back.md)
export const unstable_settings = { anchor: "index" };

export default function EventsStackLayout() {
  const screenOptions = useTabStackOptions();

  return (
    <Stack screenOptions={screenOptions}>
      <Stack.Screen name="index" />
      <Stack.Screen name="event/[identifier]" />
      <Stack.Screen name="board/[identifier]" />
      <Stack.Screen name="trail/[identifier]" />
      <Stack.Screen name="follow/[identifier]" />
      <Stack.Screen name="route/[identifier]" />
      <Stack.Screen name="create" />
      <Stack.Screen name="edit/[identifier]" />
      <Stack.Screen name="guide" />
    </Stack>
  );
}
