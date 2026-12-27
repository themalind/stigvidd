// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { useIsOnline } from "@/hooks/useIsOnline";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// keep-comment: offline, the banner above the tabs already clears the status bar
export function useTopInset(): number {
  const { top } = useSafeAreaInsets();
  const isOnline = useIsOnline();
  return isOnline ? top : 0;
}
