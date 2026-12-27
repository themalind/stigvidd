// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { floorTo, roundTo } from "@/utils/format/round-to";

describe("roundTo", () => {
  it("rounds to the nearest with the decimals asked for", () => {
    expect(roundTo(57.7249, 2)).toBe(57.72);
    expect(roundTo(57.725, 1)).toBe(57.7);
  });

  it("has nothing to round without a value", () => {
    expect(roundTo(undefined, 2)).toBeUndefined();
  });
});

describe("floorTo", () => {
  it("rounds down, so just short of a whole number stays below it", () => {
    expect(floorTo(4.99, 1)).toBe(4.9);
  });

  it("keeps a value that already has the decimals asked for", () => {
    expect(floorTo(1.15, 2)).toBe(1.15);
  });
});
