// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { WalkedRoute } from "@/data/types";

// keep-comment: for a text under "walkTrail" that names what is walked: a key ending in _sharedHike is used for a shared hike, where there is one
export function walkedKind({ isSharedHike }: WalkedRoute): { context?: "sharedHike" } {
  return isSharedHike ? { context: "sharedHike" } : {};
}
