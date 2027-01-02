// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { LatLng } from "@/data/types";
import { north } from "@/test/fixtures/trail";
import { TrailEnd } from "../trail-end";
import { WalkCoverage } from "../walk-coverage";

const TRAIL = north(0, 0.01);
const FIRST_HALF = north(0, 0.005);
const SECOND_HALF = north(0.005, 0.01);

// keep-comment: 11 m eastwards, as the step north() takes northwards
const STEP_EAST = 0.0001 / Math.cos((57.7 * Math.PI) / 180);

// keep-comment: a walk north along the trail, which then goes straight east from it
function northThenEast(to: number, steps: number): LatLng[] {
  const aside = Array.from({ length: steps }, (_, i) => ({
    latitude: 57.7 + to,
    longitude: 12.9 + (i + 1) * STEP_EAST,
  }));
  return [...north(0, to), ...aside];
}

// keep-comment: counted in steps of 11 m from the trail's first point
function toLatLng({ up, right }: { up: number; right: number }): LatLng {
  return { latitude: 57.7 + up / 10_000, longitude: 12.9 + right * STEP_EAST };
}

// keep-comment: a square of 330 m a side, a point every 11 m
const SIDE = Array.from({ length: 30 }, (_, i) => i);
const LOOP: LatLng[] = [
  ...SIDE.map((i) => ({ up: i, right: 0 })),
  ...SIDE.map((i) => ({ up: 30, right: i })),
  ...SIDE.map((i) => ({ up: 30 - i, right: 30 })),
  ...SIDE.map((i) => ({ up: 0, right: 30 - i })),
  { up: 0, right: 0 },
].map(toLatLng);
const OUT_AND_BACK = [...TRAIL, ...TRAIL.slice(0, -1).reverse()];

// keep-comment: 90 m up, 44 m across and 90 m down again, then 1.1 km away and the same way back
const TO_FAR_END = [
  ...SIDE.slice(0, 8).map((i) => ({ up: i, right: 0 })),
  ...SIDE.slice(0, 4).map((i) => ({ up: 8, right: i })),
  ...SIDE.slice(0, 8).map((i) => ({ up: 8 - i, right: 4 })),
  ...Array.from({ length: 101 }, (_, i) => ({ up: 0, right: 4 + i })),
].map(toLatLng);
const HAIRPIN = [...TO_FAR_END, ...TO_FAR_END.slice(0, -1).reverse()];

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
  { walked: "all but the last 22 m", walk: [north(0, 0.0098)], stored: [], reached: false },
  { walked: "to 45 m from the end, then 22 m aside", walk: [northThenEast(0.0096, 2)], stored: [], reached: false },
  { walked: "to 110 m from the end, then 130 m aside", walk: [northThenEast(0.009, 12)], stored: [], reached: false },
])("is reached: $reached after $walked", ({ walk, stored, reached }) => {
  expect(trailEnd(stored).pointsToEnd(walk) !== null).toBe(reached);
});

const TO_45_M = north(0, 0.0096);

it.each([
  { way: "55 m aside", walk: [northThenEast(0.0096, 5)], points: TO_45_M.length + 2 },
  {
    way: "home by car, with one fix 660 m aside",
    walk: [[...TO_45_M, ...northThenEast(0.0096, 60).slice(-1)]],
    points: TO_45_M.length,
  },
  {
    way: "55 m aside, in a second segment",
    walk: [FIRST_HALF, northThenEast(0.0096, 5).slice(FIRST_HALF.length)],
    points: TO_45_M.length - FIRST_HALF.length + 2,
  },
  {
    way: "55 m aside, after a pause",
    walk: [TO_45_M, northThenEast(0.0096, 5).slice(TO_45_M.length)],
    points: 2,
  },
])("leaves out what is more than 25 m from the trail after turning 45 m before the end: $way", ({ walk, points }) => {
  expect(trailEnd().pointsToEnd(walk)).toBe(points);
});

// keep-comment: 300 m of trail; its last 33 m cover 11 %, and a cut walk counts nothing past where it was cut
it.each([
  { way: "with points beside the trail after the turn", walk: northThenEast(0.0024, 5), reached: true },
  {
    way: "with the next point 44 m from the trail",
    walk: [...north(0, 0.0024), ...northThenEast(0.0024, 4).slice(-1)],
    reached: false,
  },
])("is reached: $reached when what is saved after turning away 33 m early is measured: $way", ({ walk, reached }) => {
  const end = new TrailEnd({ trailIdentifier: "rya", path: north(0, 0.0027), coveredParts: [] });

  expect(end.pointsToEnd([walk]) !== null).toBe(reached);
});

it.each([
  { accuracy: 5, reached: false },
  { accuracy: 25, reached: true },
])("is reached: $reached at 22 m from the end with an accuracy of $accuracy m", ({ accuracy, reached }) => {
  expect(trailEnd().pointsToEnd([north(0, 0.0098)], accuracy) !== null).toBe(reached);
});

// keep-comment: a loop that leaves and comes back to its start on two paths 11 m apart for the first 165 m
const STEM = Array.from({ length: 16 }, (_, i) => i);
const LOOP_ON_A_STEM: LatLng[] = [
  ...STEM.map((i) => ({ up: i, right: 0 })),
  ...SIDE.map((i) => ({ up: 16 + i, right: -i })),
  ...SIDE.map((i) => ({ up: 46, right: -30 + i })),
  ...SIDE.map((i) => ({ up: 46, right: i })),
  ...SIDE.map((i) => ({ up: 46 - i, right: 30 })),
  ...SIDE.map((i) => ({ up: 16, right: 30 - i })).slice(0, 29),
  ...STEM.map((i) => ({ up: 15 - i, right: 1 })),
].map(toLatLng);

it.each([
  {
    passing: "after a detour of 165 m there",
    path: LOOP,
    walk: [...LOOP.slice(8), ...Array.from({ length: 15 }, (_, i) => toLatLng({ up: -i - 1, right: 0 }))],
  },
  {
    passing: "where its first and last legs run side by side",
    path: LOOP_ON_A_STEM,
    walk: LOOP_ON_A_STEM.slice(24),
  },
])("is not reached when a loop begun midway passes the trail's start, $passing", ({ path, walk }) => {
  const end = new TrailEnd({ trailIdentifier: "rya", path, coveredParts: [] });

  expect(walk.filter((_, index) => end.pointsToEnd([walk.slice(0, index + 1)]) !== null)).toEqual([]);
});

it.each([
  { where: "midway", stored: LOOP.slice(0, 60), walk: LOOP.slice(64) },
  { where: "at its start", stored: LOOP.slice(80), walk: LOOP.slice(5, 83) },
])("is reached although a gap was left between two walks of a loop, $where", ({ stored, walk }) => {
  const end = new TrailEnd({ trailIdentifier: "rya", path: LOOP, coveredParts: [stored] });

  expect(end.pointsToEnd([[...walk, ...LOOP.slice(83)]])).not.toBeNull();
});

// keep-comment: the points asked one at a time, until the walk has ended; null if it never does
function pointsSaved(path: LatLng[], walk: LatLng[]): number | null {
  const end = new TrailEnd({ trailIdentifier: "rya", path, coveredParts: [] });
  for (let count = 1; count <= walk.length; count++) {
    const points = end.pointsToEnd([walk.slice(0, count)]);
    if (points !== null) return points;
  }
  return null;
}

it("ends a walk that turns 33 m before the trail's end and goes back along it, where it turned", () => {
  const out = north(0, 0.0097);

  expect(pointsSaved(TRAIL, [...out, ...out.slice(0, -1).reverse()])).toBe(out.length);
});

it.each([
  { way: "back along the trail", home: north(0, 0.0097).slice(0, -1).reverse() },
  { way: "off the trail", home: northThenEast(0.0097, 10).slice(-10) },
])("ends a walk that began 220 m in, went to the start first and turned near the end, $way", ({ home }) => {
  const toTheEnd = [...north(0, 0.002).reverse(), ...north(0.0001, 0.0097)];
  const saved = pointsSaved(TRAIL, [...toTheEnd, ...home]);

  // keep-comment: a point or two beside the trail can come after the turn
  expect(saved).toBeGreaterThanOrEqual(toTheEnd.length);
  expect(saved).toBeLessThanOrEqual(toTheEnd.length + 2);
});

it("ends a walk that turned back near the trail's end although it was not asked as it got 100 m from there", () => {
  const out = north(0, 0.0097);
  const back = out.slice(0, -1).reverse();

  expect(trailEnd().pointsToEnd([[...out, ...back.slice(0, 20)]])).toBe(out.length);
});

it("does not end a loop at its start when the first stretch ahead is left from earlier walks", () => {
  // keep-comment: metres 121 to 385 of a 1.3 km loop walked before, and today from there round to the start: 91 %
  const end = new TrailEnd({ trailIdentifier: "rya", path: LOOP, coveredParts: [LOOP.slice(11, 36)] });

  expect(end.pointsToEnd([LOOP.slice(35)])).toBeNull();
});

it("goes on to the end after a late pause when the walk went to the trail's start first", () => {
  const beforePause = [...north(0, 0.002).reverse(), ...north(0.0001, 0.0092)];
  const afterPause = north(0.0092, 0.01);
  const end = trailEnd();

  const reachedAt = afterPause.findIndex(
    (_, index) => end.pointsToEnd([beforePause, afterPause.slice(0, index + 1)]) !== null,
  );

  // keep-comment: the last point but one, 11 m from the end
  expect(reachedAt).toBe(afterPause.length - 2);
});

it("does not take a detour for leaving a place that the walk was at long before", () => {
  const path = north(0, 0.011);
  // keep-comment: on to the trail 220 m in, to its start, and 44 m aside and back 120 m before the end
  const detour = [1, 2, 3, 4, 3, 2, 1].map((i) => toLatLng({ up: 99, right: i }));
  const walk = [...north(0, 0.002).reverse(), ...north(0.0001, 0.0099), ...detour, ...north(0.0099, 0.011)];

  // keep-comment: the last point but one, 11 m from the end
  expect(pointsSaved(path, walk)).toBe(walk.length - 1);
});

it("ends a loop where the walk began although it went beside the first stretch from there", () => {
  const beside = Array.from({ length: 11 }, (_, i) => toLatLng({ up: 9 + i, right: -5 }));
  const walk = [...LOOP.slice(8, 9), ...beside, ...LOOP.slice(20), ...LOOP.slice(1, 9)];

  // keep-comment: the last point but one, 11 m from where it began
  expect(pointsSaved(LOOP, walk)).toBe(walk.length - 1);
});

it("measures a cut it has refused only once", () => {
  const end = trailEnd();
  const walk = [...north(0, 0.002).reverse(), ...north(0.0001, 0.0094)];
  const measure = jest.spyOn(WalkCoverage.prototype, "measure");

  const answers = Array.from({ length: 4 }, (_, i) => end.pointsToEnd([walk.slice(0, walk.length - 3 + i)]));

  expect(answers).toEqual([null, null, null, null]);
  // keep-comment: once for where the walk came on, once for the trail's start
  expect(measure).toHaveBeenCalledTimes(2);
});

it("does not end a loop where a longer stretch than a gap is left up to where the walk began", () => {
  // keep-comment: 165 m of a 1.3 km loop walked before, and today from 290 m after its start round to the start: 91 %
  const end = new TrailEnd({ trailIdentifier: "rya", path: LOOP, coveredParts: [LOOP.slice(0, 16)] });

  expect(end.pointsToEnd([LOOP.slice(26)])).toBeNull();
});

it("ends a loop begun 90 m after its start when the walk leaves for good at the start", () => {
  const toTheStart = LOOP.slice(8);
  const home = Array.from({ length: 30 }, (_, i) => toLatLng({ up: -i - 1, right: 0 }));

  // keep-comment: two more points, 11 and 22 m away, are still on the trail
  expect(pointsSaved(LOOP, [...toTheStart, ...home])).toBe(toTheStart.length + 2);
});

// keep-comment: 3.6 km, whose last 290 m pass 44 m from the end, go on 110 m, and come back
it("does not end a trail that passes near its own end before it gets there", () => {
  const path = [
    ...Array.from({ length: 311 }, (_, i) => ({ up: i, right: 0 })),
    ...SIDE.slice(0, 4).map((i) => ({ up: 311, right: i })),
    ...SIDE.slice(0, 12).map((i) => ({ up: 311 - i, right: 4 })),
  ].map(toLatLng);

  expect(pointsSaved(path, path)).toBe(path.length - 1);
});

it.each([
  { trail: "a trail of 110 m", path: north(0, 0.001), walk: north(0, 0.001) },
  { trail: "a trail of 500 m", path: north(0, 0.0045), walk: north(0, 0.0045) },
  { trail: "a trail of 1.1 km", path: TRAIL, walk: TRAIL },
  { trail: "a trail walked backwards", path: TRAIL, walk: [...TRAIL].reverse() },
  { trail: "a trail out and back", path: OUT_AND_BACK, walk: OUT_AND_BACK },
  { trail: "a loop", path: LOOP, walk: LOOP },
  {
    trail: "a loop begun 90 m after its start",
    path: LOOP,
    walk: [...LOOP.slice(8), ...LOOP.slice(1, 9)],
  },
  {
    trail: "a loop joined 90 m after its start from 22 m beside it",
    path: LOOP,
    walk: [toLatLng({ up: 8, right: -2 }), ...LOOP.slice(9), ...LOOP.slice(1, 9)],
  },
  { trail: "a trail out and back that bends near its start", path: HAIRPIN, walk: HAIRPIN },
])("ends $trail within 15 m of where the walk does, when asked at each point", ({ path, walk }) => {
  const end = new TrailEnd({ trailIdentifier: "rya", path, coveredParts: [] });
  const reachedAt = walk.findIndex((_, index) => end.pointsToEnd([walk.slice(0, index + 1)]) !== null);

  // keep-comment: the last point but one, with 11 m between the points
  expect(reachedAt).toBe(walk.length - 2);
});
