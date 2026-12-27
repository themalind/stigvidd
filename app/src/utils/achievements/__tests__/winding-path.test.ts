// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import {
  bendsOf,
  openGroundAt,
  pathData,
  pointAt,
  windingPath,
  WindingPathShape,
} from "@/utils/achievements/winding-path";

const UP_SHAPE: WindingPathShape = { width: 300, height: 400, direction: "up", turns: 2, margin: 20 };
const UP = windingPath(UP_SHAPE);
const ACROSS = windingPath({ width: 300, height: 60, direction: "across", turns: 1.5, margin: 10 });

it("runs from the bottom to the top, inside its margin", () => {
  expect(pointAt(UP, 0)).toEqual({ x: 150, y: 380 });
  expect(pointAt(UP, 1).y).toBeCloseTo(20);
  expect(Math.min(...UP.xs)).toBeGreaterThanOrEqual(20 - 1e-9);
  expect(Math.max(...UP.xs)).toBeLessThanOrEqual(280 + 1e-9);
});

it("runs from left to right across", () => {
  expect(pointAt(ACROSS, 0).x).toBeCloseTo(10);
  expect(pointAt(ACROSS, 1).x).toBeCloseTo(290);
});

it("places a share of the length along the path, not along the height", () => {
  const half = pointAt(UP, 0.5);
  const index = UP.xs.findIndex((x, i) => Math.hypot(x - half.x, (UP.ys[i] ?? 0) - half.y) < 3);

  expect(UP.lengths[index]).toBeCloseTo(UP.length / 2, -1);
});

it("keeps a share outside 0 to 1 on the path's ends", () => {
  expect(pointAt(UP, -1)).toEqual(pointAt(UP, 0));
  expect(pointAt(UP, 2)).toEqual(pointAt(UP, 1));
});

it("bends at the outermost points, right first and then left", () => {
  const xs = bendsOf(UP_SHAPE).map((bend) => Math.round(pointAt(UP, bend).x));

  expect(xs).toEqual([280, 20, 280, 20]);
});

it("counts a bend the path ends in", () => {
  expect(bendsOf({ ...UP_SHAPE, turns: 2.25 }).at(-1)).toBe(1);
});

it("has the open ground opposite a bend well clear of the path", () => {
  for (const bend of bendsOf(UP_SHAPE)) {
    const ground = openGroundAt(UP, UP_SHAPE, bend);
    const clearance = Math.min(...UP.xs.map((x, i) => Math.hypot(x - ground.x, (UP.ys[i] ?? 0) - ground.y)));

    expect(clearance).toBeGreaterThan(40);
  }
});

it("draws as one line through every point", () => {
  const data = pathData(ACROSS);

  expect(data.startsWith("M10.00 30.00")).toBe(true);
  expect(data.match(/L/g)).toHaveLength(ACROSS.xs.length - 1);
});
