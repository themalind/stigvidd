// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { LatLng } from "@/data/types";
import { north } from "@/test/fixtures/trail";
import { TrailEnd } from "../trail-end";

const TRAIL = north(0, 0.01);
const FIRST_HALF = north(0, 0.005);
const SECOND_HALF = north(0.005, 0.01);

function trailEnd(coveredParts: LatLng[][] = []) {
  return new TrailEnd({ trailIdentifier: "rya", path: TRAIL, coveredParts });
}

it.each([
  { walked: "the whole trail", walk: [TRAIL], stored: [], reached: true },
  { walked: "the rest of a trail begun before", walk: [SECOND_HALF], stored: [FIRST_HALF], reached: true },
  { walked: "half the trail and back to the start", walk: [FIRST_HALF, north(0, 0)], stored: [], reached: false },
  {
    walked: "a few steps past 90 %, from where the last walk stopped",
    walk: [north(0.0088, 0.0092)],
    stored: [north(0, 0.0088)],
    reached: false,
  },
  { walked: "over 90 % but not to the end", walk: [north(0, 0.0093)], stored: [], reached: false },
])("is reached: $reached after $walked", ({ walk, stored, reached }) => {
  expect(trailEnd(stored).isReached(walk)).toBe(reached);
});

it("is reached at the first point within 50 m of the end, when asked at each point", () => {
  const end = trailEnd();
  const reachedAt = TRAIL.findIndex((_, index) => end.isReached([TRAIL.slice(0, index + 1)]));

  // keep-comment: 45 m from the end, with 11 m between the points
  expect(TRAIL.length - 1 - reachedAt).toBe(4);
});
