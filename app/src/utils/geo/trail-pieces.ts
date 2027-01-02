// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { LatLng } from "@/data/types";
import { adjacentPairs } from "@/utils/adjacent-pairs";
import { LocalMetricProjection, Metric } from "./local-metric-projection";

// keep-comment: the backend's piece length and TrailProgress:ToleranceMetres (TrailCoverage.cs); the shared fixture test keeps them equal
const PIECE_METRES = 5;
export const TOLERANCE_METRES = 25;
// keep-comment: stored stretches lie on the trail, simplified to 2 m; the GPS tolerance would spread them to a parallel leg
const STORED_TOLERANCE_METRES = 3;
const GRID_METRES = 50;
// keep-comment: a trail whose ends are this near each other is a loop, or runs out and back
const LOOP_METRES = 50;
const SAME_POINT_METRES = 1e-6;

export type Piece = { start: Metric; end: Metric; middle: Metric; metres: number };
export type Nearest = { point: Metric; metres: number };
// keep-comment: pieces in a row, by the first's and the last's index
export type Stretch = { first: number; last: number; metres: number };
// keep-comment: metres are the covered and the whole trail's length, so what is left can be shown
export type TrailCoverageResult = { percent: number; covered: LatLng[][]; metres: number; trailMetres: number };

// keep-comment: the trail cut into 5 m pieces in metres, as the backend's TrailCoverage, with a grid to find the pieces near a point
export class TrailPieces {
  readonly projection: LocalMetricProjection;
  // keep-comment: where the trail starts and stops; the same place for a loop and for a trail out and back
  readonly ends: Metric[];
  private readonly pieces: Piece[];
  private readonly trailMetres: number;
  private readonly grid = new Map<number, number[]>();

  constructor(trail: readonly LatLng[]) {
    this.projection = LocalMetricProjection.centredOn(trail);
    const line = trail.map((point) => this.projection.project(point));
    this.ends = [...line.slice(0, 1), ...line.slice(-1)];
    this.pieces = cut(dissolve(line));
    this.trailMetres = this.pieces.reduce((sum, piece) => sum + piece.metres, 0);
    this.pieces.forEach((piece, index) => {
      const key = cellKey(cellOf(piece.middle.x), cellOf(piece.middle.y));
      const cell = this.grid.get(key);
      if (cell) cell.push(index);
      else this.grid.set(key, [index]);
    });
  }

  // keep-comment: the pieces the server's stored stretches cover; they end on piece bounds, so a piece past an end never counts
  storedCovered(stored: readonly LatLng[][]): Set<number> {
    const lines = stored
      .map((line) => line.map((point) => this.projection.project(point)))
      .filter((line) => line.length >= 2);
    const ends = new Set(lines.flatMap((line) => [line[0], line.at(-1)]));
    const nearest = new Map<number, Nearest>();

    for (const line of lines) {
      for (const [from, to] of adjacentPairs(line)) {
        this.forEachPieceAround(from, to, STORED_TOLERANCE_METRES, (piece, index) => {
          const candidate = closestOnSegment(piece.middle, from, to);
          const best = nearest.get(index);
          if (best === undefined || candidate.metres < best.metres) nearest.set(index, candidate);
        });
      }
    }

    // keep-comment: closestOnSegment returns the segment's own end object when the nearest point is an end, so identity is enough
    return new Set(
      [...nearest]
        .filter(([, best]) => best.metres <= STORED_TOLERANCE_METRES && !ends.has(best.point))
        .map(([index]) => index),
    );
  }

  // keep-comment: the share of the trail the pieces make up, rounded as the backend does
  percent(covered: ReadonlySet<number>): number {
    if (this.trailMetres === 0) return 0;
    return Math.round(Math.min(1, this.metresOf(covered) / this.trailMetres) * 10000) / 100;
  }

  // keep-comment: the covered pieces joined into lines for drawing, with their share and length
  result(covered: ReadonlySet<number>): TrailCoverageResult {
    const lines: Metric[][] = [];
    let line: Metric[] = [];

    this.pieces.forEach((piece, index) => {
      const previous = line.at(-1);
      if (!covered.has(index) || (previous && distance(previous, piece.start) > SAME_POINT_METRES)) {
        if (line.length >= 2) lines.push(line);
        line = [];
      }
      if (!covered.has(index)) return;
      if (line.length === 0) line.push(piece.start);
      line.push(piece.end);
    });
    if (line.length >= 2) lines.push(line);

    return {
      percent: this.percent(covered),
      covered: lines.map((points) => points.map((point) => this.projection.unproject(point))),
      metres: this.metresOf(covered),
      trailMetres: this.trailMetres,
    };
  }

  // keep-comment: whether a lap ends where it starts; true for a trail out and back too
  get isLoop(): boolean {
    const [start, stop] = this.ends;
    return start !== undefined && stop !== undefined && distance(start, stop) <= LOOP_METRES;
  }

  // keep-comment: whether any of these pieces lies next to a stretch, or as near it as a walk beside them covers
  borders({ first, last }: Stretch, among: ReadonlySet<number>): boolean {
    return this.isWithinReach(first, -1, among) || this.isWithinReach(last, 1, among);
  }

  // keep-comment: on a ring the last piece comes before the first
  private isWithinReach(from: number, step: 1 | -1, among: ReadonlySet<number>): boolean {
    const count = this.pieces.length;
    const isRing = this.isRing();
    let metres = 0;
    for (let index = from + step; metres <= TOLERANCE_METRES; index += step) {
      const wrapped = isRing ? (index + count) % count : index;
      const piece = this.pieces[wrapped];
      if (!piece || wrapped === from) return false;
      if (among.has(wrapped)) return true;
      metres += piece.metres;
    }
    return false;
  }

  // keep-comment: the pieces of a trail out and back are kept once, so they end at its far end and make no ring
  private isRing(): boolean {
    const first = this.pieces[0];
    const last = this.pieces.at(-1);
    return first !== undefined && last !== undefined && distance(first.start, last.end) <= LOOP_METRES;
  }

  // keep-comment: the stretches not covered that come within the given distance of a point; on a ring one may run past the start
  leftNear(point: Metric, within: number, covered: ReadonlySet<number>): Stretch[] {
    const stretches: (Stretch & { isNear: boolean })[] = [];
    this.pieces.forEach((piece, index) => {
      if (covered.has(index)) return;
      const isNear = distance(piece.middle, point) <= within;
      const open = stretches.at(-1);
      if (open?.last === index - 1) {
        open.last = index;
        open.metres += piece.metres;
        open.isNear ||= isNear;
      } else {
        stretches.push({ first: index, last: index, metres: piece.metres, isNear });
      }
    });
    const head = stretches[0];
    const tail = stretches.at(-1);
    if (head && tail && head !== tail && head.first === 0 && tail.last === this.pieces.length - 1 && this.isRing()) {
      tail.last = head.last;
      tail.metres += head.metres;
      tail.isNear ||= head.isNear;
      stretches.shift();
    }
    return stretches.filter((stretch) => stretch.isNear);
  }

  metresOf(covered: ReadonlySet<number>): number {
    return this.pieces.reduce((sum, piece, index) => (covered.has(index) ? sum + piece.metres : sum), 0);
  }

  nearestOnTrail(point: Metric, within: number): Nearest | null {
    let best: Nearest | null = null;
    this.forEachPieceAround(point, point, within, (piece) => {
      const candidate = closestOnSegment(point, piece.start, piece.end);
      if (best === null || candidate.metres < best.metres) best = candidate;
    });
    return best;
  }

  isWithin(point: Metric, metres: number): boolean {
    const nearest = this.nearestOnTrail(point, metres);
    return nearest !== null && nearest.metres <= metres;
  }

  // keep-comment: the pieces whose middle may lie within the reach of the segment from-to
  forEachPieceAround(from: Metric, to: Metric, reach: number, visit: (piece: Piece, index: number) => void) {
    const margin = reach + PIECE_METRES;
    for (let x = cellOf(Math.min(from.x, to.x) - margin); x <= cellOf(Math.max(from.x, to.x) + margin); x++) {
      for (let y = cellOf(Math.min(from.y, to.y) - margin); y <= cellOf(Math.max(from.y, to.y) + margin); y++) {
        for (const index of this.grid.get(cellKey(x, y)) ?? []) {
          const piece = this.pieces[index];
          if (piece) visit(piece, index);
        }
      }
    }
  }
}

// keep-comment: the nearest point is from or to itself, not a copy, when the segment's end is nearest
export function closestOnSegment(point: Metric, from: Metric, to: Metric): Nearest {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0 ? 0 : ((point.x - from.x) * dx + (point.y - from.y) * dy) / lengthSquared;
  const closest = t <= 0 ? from : t >= 1 ? to : along(from, to, t);
  return { point: closest, metres: distance(point, closest) };
}

export function distance(a: Metric, b: Metric): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

// keep-comment: each stretch the trail runs twice (out and back) kept once, as the backend's union does
function dissolve(trail: Metric[]): [Metric, Metric][] {
  const seen = new Set<string>();
  return adjacentPairs(trail).filter(([from, to]) => {
    if (distance(from, to) === 0) return false;
    const key = [pointKey(from), pointKey(to)].sort().join("|");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function cut(segments: [Metric, Metric][]): Piece[] {
  return segments.flatMap(([from, to]) => {
    const length = distance(from, to);
    const count = Math.max(1, Math.ceil(length / PIECE_METRES));
    return Array.from({ length: count }, (_, k) => {
      const start = along(from, to, k / count);
      const end = along(from, to, (k + 1) / count);
      return { start, end, middle: along(start, end, 0.5), metres: length / count };
    });
  });
}

function along(from: Metric, to: Metric, fraction: number): Metric {
  return { x: from.x + (to.x - from.x) * fraction, y: from.y + (to.y - from.y) * fraction };
}

function cellOf(metres: number): number {
  return Math.floor(metres / GRID_METRES);
}

// keep-comment: one number per cell; unique for cells within 1,600 km of the trail's middle
function cellKey(x: number, y: number): number {
  return (x + 32768) * 65536 + (y + 32768);
}

function pointKey(point: Metric): string {
  return `${point.x.toFixed(3)},${point.y.toFixed(3)}`;
}
