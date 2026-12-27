// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { addOpacity } from "@/utils/add-opacity";

it.each([
  ["rgb(1, 2, 3)", "rgba(1, 2, 3, 0.5)"],
  ["hsl(180, 12%, 94%)", "hsla(180, 12%, 94%, 0.5)"],
  ["#ffffff", "#ffffff"],
])("turns %s into %s", (color, expected) => {
  expect(addOpacity(color, 0.5)).toBe(expected);
});
