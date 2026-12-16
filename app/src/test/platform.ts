// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { Platform } from "react-native";

// Jest restores it before the next test. keep-comment: package.json's restoreMocks
export function setPlatform(os: "ios" | "android") {
  jest.replaceProperty(Platform, "OS", os);
}
