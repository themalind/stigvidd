// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { monthSummary } from "../month-km";

const JANUARY = new Date(2027, 0, 15);

const december = (km: number) => ({ year: 2026, month: 12, km });
const january = (km: number) => ({ year: 2027, month: 1, km });
const lastJanuary = (km: number) => ({ year: 2026, month: 1, km });

it("praises a month with more km than the one before, across the new year", () => {
  expect(monthSummary([december(10), january(12)], JANUARY)).toEqual({
    km: 12,
    praise: { result: "more", than: "lastMonth" },
  });
});

it("praises a month that is just as far", () => {
  expect(monthSummary([december(10), january(10)], JANUARY).praise).toEqual({ result: "equal", than: "lastMonth" });
});

it("says nothing when the month is behind", () => {
  expect(monthSummary([december(10), january(9.9)], JANUARY)).toEqual({ km: 9.9, praise: null });
});

it("says nothing when nothing is walked this month, or ever", () => {
  expect(monthSummary([{ year: 2026, month: 11, km: 5 }], JANUARY)).toEqual({ km: 0, praise: null });
  expect(monthSummary([], JANUARY)).toEqual({ km: 0, praise: null });
});

it("compares with the same month last year once there is a year of walks", () => {
  expect(monthSummary([lastJanuary(5), december(40), january(6)], JANUARY).praise).toEqual({
    result: "more",
    than: "lastYear",
  });
  expect(monthSummary([lastJanuary(7), december(1), january(6)], JANUARY).praise).toBeNull();
});
