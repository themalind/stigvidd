// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import * as Location from "expo-location";
import { withTimeout } from "./with-timeout";

// keep-comment: a fix can wait forever in dense forest or indoors
export const POSITION_TIMEOUT_MS = 15_000;

// keep-comment: a fix from the last half minute if there is a good one, else a new one; location access must be granted
export function readCurrentPosition(): Promise<Location.LocationObject> {
  return withTimeout(
    async () =>
      (await Location.getLastKnownPositionAsync({ maxAge: 30000, requiredAccuracy: 100 })) ??
      (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High })),
    POSITION_TIMEOUT_MS,
    "Reading the current position timed out",
  );
}
