// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { formatDistanceKm, formatFloored, formatWalkedKm } from "@/utils/format/format-distance";

describe("formatFloored", () => {
  it("shows one decimal, rounded down, and none for a whole number", () => {
    expect(formatFloored(2.96)).toBe("2,9");
    expect(formatFloored(127)).toBe("127");
  });

  it("shows two decimals below 1", () => {
    expect(formatFloored(0.096)).toBe("0,09");
  });
});

describe("formatWalkedKm", () => {
  it("shows metres as km with two decimals", () => {
    expect(formatWalkedKm(0)).toBe("0.00 km");
    expect(formatWalkedKm(1239)).toBe("1.24 km");
  });
});

describe("formatDistanceKm", () => {
  it("shows metres below one kilometre", () => {
    expect(formatDistanceKm(0.45)).toBe("450 m");
  });

  it("rounds metres to the nearest ten", () => {
    expect(formatDistanceKm(0.447)).toBe("450 m");
  });

  it("promotes to kilometres when rounding reaches 1000 metres", () => {
    expect(formatDistanceKm(0.995)).toBe("1,0 km");
  });

  it("uses a Swedish decimal comma", () => {
    expect(formatDistanceKm(3.24)).toBe("3,2 km");
  });

  it("drops the decimal above ten kilometres", () => {
    expect(formatDistanceKm(127.4)).toBe("127 km");
  });

  it("handles zero", () => {
    expect(formatDistanceKm(0)).toBe("0 m");
  });
});
