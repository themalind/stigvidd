// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { ActiveHike, LocationData, Segment } from "@/data/types";
import { hasRecordedPoints, recordedWalk } from "@/utils/geo/recorded-walk";

function fix(timeStamp: number): LocationData {
  return { data: { latitude: 57 + timeStamp / 1000, longitude: 12 }, timeStamp };
}

function segment(...times: number[]): Segment {
  return { coordinates: times.map(fix), distance: 0, startTime: times[0] ?? 0 };
}

function hike(...segments: Segment[]): ActiveHike {
  return { segments, totalDistance: 0, totalTime: 0 };
}

function latitudes(walk: { latitude: number }[][]) {
  return walk.map((line) => line.map((point) => Math.round((point.latitude - 57) * 1000)));
}

it("is one line per finished segment while paused", () => {
  expect(latitudes(recordedWalk(hike(segment(1, 2), segment(5, 6)), null))).toEqual([
    [1, 2],
    [5, 6],
  ]);
});

it("adds the open segment as its own line", () => {
  expect(latitudes(recordedWalk(hike(segment(1, 2)), segment(5, 6)))).toEqual([
    [1, 2],
    [5, 6],
  ]);
});

it("is nothing before anything is stored", () => {
  expect(recordedWalk(hike(), null)).toEqual([]);
});

it.each([
  ["nothing recorded", hike(), null, false],
  ["an open segment without a point", hike(), segment(), false],
  ["an open segment with a point", hike(), segment(1), true],
  ["a finished segment while paused", hike(segment(1, 2)), null, true],
])("tells whether there is anything to save: %s", (_, recorded, open, expected) => {
  expect(hasRecordedPoints(recorded, open)).toBe(expected);
});
