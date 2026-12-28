// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { AppState } from "react-native";

// keep-comment: iOS is "inactive" under the notification centre or a call, with the app still in view
export function isAppVisible(): boolean {
  return AppState.currentState !== "background";
}
