// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { Text } from "react-native";

// A stand-in screen that shows only its label, for tests that navigate between routes.
export function page(label: string) {
  return function Page() {
    return <Text>{label}</Text>;
  };
}
