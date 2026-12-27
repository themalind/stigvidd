// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { svgLinePath } from "@/utils/geo/svg-line-path";

export interface Point {
  x: number;
  y: number;
}

export interface WindingPathShape {
  width: number;
  height: number;
  // keep-comment: up runs from the bottom to the top, across from left to right
  direction: "up" | "across";
  turns: number;
  margin: number;
}

// keep-comment: plain arrays, so a worklet can walk them on the UI thread
export interface WindingPath {
  xs: number[];
  ys: number[];
  // keep-comment: the distance along the path to each point
  lengths: number[];
  length: number;
}

const SAMPLES = 160;

export function windingPath({ width, height, direction, turns, margin }: WindingPathShape): WindingPath {
  const xs: number[] = [];
  const ys: number[] = [];
  const lengths: number[] = [];
  let length = 0;

  for (let i = 0; i <= SAMPLES; i++) {
    const t = i / SAMPLES;
    const sway = Math.sin(t * turns * 2 * Math.PI);
    const x = direction === "up" ? width / 2 + sway * (width / 2 - margin) : margin + t * (width - 2 * margin);
    const y =
      direction === "up" ? height - margin - t * (height - 2 * margin) : height / 2 - sway * (height / 2 - margin);

    const previousX = xs.at(-1);
    const previousY = ys.at(-1);
    if (previousX !== undefined && previousY !== undefined) length += Math.hypot(x - previousX, y - previousY);
    xs.push(x);
    ys.push(y);
    lengths.push(length);
  }

  return { xs, ys, lengths, length };
}

// keep-comment: at is the share of the path's length, 0 to 1; a worklet, so the walking dot can call it each frame
export function pointAt(path: WindingPath, at: number): Point {
  "worklet";
  const target = Math.min(Math.max(at, 0), 1) * path.length;
  let i = 1;
  while (i < path.lengths.length - 1 && (path.lengths[i] ?? 0) < target) i++;

  const startLength = path.lengths[i - 1] ?? 0;
  const endLength = path.lengths[i] ?? startLength;
  const within = endLength > startLength ? (target - startLength) / (endLength - startLength) : 0;
  const x0 = path.xs[i - 1] ?? 0;
  const y0 = path.ys[i - 1] ?? 0;
  return { x: x0 + ((path.xs[i] ?? x0) - x0) * within, y: y0 + ((path.ys[i] ?? y0) - y0) * within };
}

// keep-comment: how far in from the margin the open ground is, and how far below the bend's height the scenery has its foot
const OPEN_GROUND_INSET = 30;
const OPEN_GROUND_DROP = 12;

// keep-comment: the shares of the length where the path turns back; a bend is halfway between two crossings of the middle
export function bendsOf({ turns }: WindingPathShape): number[] {
  const halfTurns = turns * 2;
  return Array.from({ length: Math.floor(halfTurns + 0.5) }, (_, bend) => (bend + 0.5) / halfTurns);
}

// keep-comment: for a path going up: the empty ground on the other side from a bend, where scenery stands clear of the path
export function openGroundAt(path: WindingPath, { width, margin }: WindingPathShape, bend: number): Point {
  const { x, y } = pointAt(path, bend);
  const inset = margin + OPEN_GROUND_INSET;
  return { x: x > width / 2 ? inset : width - inset, y: y + OPEN_GROUND_DROP };
}

export function pathData(path: WindingPath): string {
  return svgLinePath(path.xs.map((x, i) => [x, path.ys[i] ?? 0]));
}
