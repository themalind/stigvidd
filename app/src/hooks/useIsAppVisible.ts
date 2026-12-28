// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { isAppVisible } from "@/services/app-visibility";
import { useSyncExternalStore } from "react";
import { AppState } from "react-native";

const subscribe = (onChange: () => void) => {
  const subscription = AppState.addEventListener("change", onChange);
  return () => subscription.remove();
};

// keep-comment: a recording keeps screens rendering in the background, where useIsFocused is still true
export function useIsAppVisible(): boolean {
  return useSyncExternalStore(subscribe, isAppVisible);
}
