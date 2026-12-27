// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { useTopInset } from "@/hooks/useTopInset";

// The options every tab's stack shares: no header, and the content below the status bar.
export function useTabStackOptions() {
  const paddingTop = useTopInset();
  return { headerShown: false, contentStyle: { paddingTop } };
}
