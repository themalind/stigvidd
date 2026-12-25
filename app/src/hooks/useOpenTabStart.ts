// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { screensInTab } from "@/utils/navigation";
import { router, useNavigationContainerRef } from "expo-router";
import { TabActions } from "expo-router/react-navigation";

const TAB_OF = {
  "/(tabs)/trails": "trails",
  "/(tabs)/(profile-stack)/login": "(profile-stack)",
} as const;

const LIVE_MAP = "follow/[identifier]";

// Opens a tab's start screen and closes what the tab had open on top of it; navigate would add a second start screen.
// A trail being followed stays open beneath the start screen, so back returns to it.
export function useOpenTabStart() {
  const navigation = useNavigationContainerRef();

  return (start: keyof typeof TAB_OF) => {
    if (screensInTab(navigation.getRootState(), TAB_OF[start])?.includes(LIVE_MAP)) {
      router.navigate(start);
      return;
    }
    // keep-comment: expo-router before 58.0.35 drops a dismissTo into another tab (docs/notes/router-push-into-unmounted-tab-has-no-back.md)
    navigation.dispatch(TabActions.jumpTo(TAB_OF[start]));
    router.dismissTo(start);
  };
}
