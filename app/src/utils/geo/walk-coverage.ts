// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { LatLng } from "@/data/types";
import { Metric } from "./local-metric-projection";
import { closestOnSegment, distance, Nearest, Piece, TOLERANCE_METRES, TrailPieces } from "./trail-pieces";

// keep-comment: HikeMetrics:JumpMetres; a longer step is a GPS jump and splits the walk
const JUMP_METRES = 100;
// keep-comment: the walk's last stretch, long enough that one stray fix does not count as walking beside the trail
const OFF_TRAIL_TAIL_METRES = 30;
// keep-comment: farther than this the user has left the trail, not taken a path beside it
const OFF_TRAIL_MAX_METRES = 150;
// keep-comment: a trail's end is often a car park or a sign, not a point one stands on
const ARRIVAL_METRES = 50;

export type OffTrail = { metres: number; position: LatLng; nearest: LatLng };

export type WalkReading = { covered: Set<number>; offTrail: OffTrail | null; arrived: boolean };

// keep-comment: the pieces a recording covers, fed its points as they come; each new step looks only at the pieces around it
export class WalkCoverage {
  private runs: Metric[][] = [];
  private fed: { points: number; first: LatLng }[] = [];
  private nearest = new Map<number, { piece: Piece; best: Nearest }>();
  // keep-comment: where the walk first came onto the trail
  private entry: Metric | null = null;
  private hasLeftEntry = false;

  constructor(private readonly trail: TrailPieces) {}

  // keep-comment: a fresh reading per call; the React Compiler keys covered() on this instance (docs/notes/react-compiler-caches-method-calls-by-object-identity.md)
  measure(walk: readonly LatLng[][]): WalkReading {
    this.update(walk);
    return { covered: this.covered(), offTrail: this.offTrail(), arrived: this.arrived() };
  }

  // keep-comment: the walk stands where a lap can end, where it came onto the trail or at one of the trail's ends, and has been away from its start
  arrived(): boolean {
    const last = this.runs.at(-1)?.at(-1);
    if (!last || !this.entry || !this.hasLeftEntry) return false;
    return [this.entry, ...this.trail.ends].some((place) => distance(place, last) <= ARRIVAL_METRES);
  }

  // keep-comment: the recording's segments so far; a segment that was dropped or replaced starts the count over
  update(walk: readonly LatLng[][]): void {
    if (this.rewound(walk)) this.reset();
    walk.forEach((segment, index) => {
      const fed = this.fed[index];
      const first = segment[0];
      if (!first) return;
      if (!fed) this.runs.push([]);
      for (const position of segment.slice(fed?.points ?? 0)) this.add(this.trail.projection.project(position));
      this.fed[index] = { points: segment.length, first };
    });
  }

  // keep-comment: a piece is covered when the walk passes its middle alongside it; at the walk's ends only when past the middle, as the backend
  covered(): Set<number> {
    const ends = new Set(this.runs.flatMap((run) => [run[0], run.at(-1)]));
    return new Set(
      [...this.nearest]
        .filter(
          ([, { piece, best }]) =>
            best.metres <= TOLERANCE_METRES && (!ends.has(best.point) || best.metres <= piece.metres / 2),
        )
        .map(([index]) => index),
    );
  }

  // keep-comment: the walk's last stretch lies beside the trail, too far to count yet near enough to be a parallel path
  offTrail(): OffTrail | null {
    const tail = lastStretch(this.runs.at(-1) ?? [], OFF_TRAIL_TAIL_METRES);
    const nearest = tail.map((point) => this.trail.nearestOnTrail(point, OFF_TRAIL_MAX_METRES));
    const beside =
      nearest.length > 0 &&
      nearest.every((near) => near !== null && near.metres > TOLERANCE_METRES && near.metres <= OFF_TRAIL_MAX_METRES);
    const position = tail.at(-1);
    const last = nearest.at(-1);
    if (!beside || !position || !last) return null;

    return {
      metres: Math.round(last.metres),
      position: this.trail.projection.unproject(position),
      nearest: this.trail.projection.unproject(last.point),
    };
  }

  private isOnTrail(point: Metric): boolean {
    const nearest = this.trail.nearestOnTrail(point, TOLERANCE_METRES);
    return nearest !== null && nearest.metres <= TOLERANCE_METRES;
  }

  private add(point: Metric) {
    if (!this.entry && this.isOnTrail(point)) this.entry = point;
    if (this.entry && distance(this.entry, point) > ARRIVAL_METRES) this.hasLeftEntry = true;
    const run = this.runs.at(-1);
    const previous = run?.at(-1);
    if (!run || !previous || distance(previous, point) > JUMP_METRES) {
      this.runs.push([point]);
      return;
    }

    run.push(point);
    this.trail.forEachPieceAround(previous, point, TOLERANCE_METRES, (piece, index) => {
      const candidate = closestOnSegment(piece.middle, previous, point);
      const current = this.nearest.get(index);
      if (current === undefined || candidate.metres < current.best.metres)
        this.nearest.set(index, { piece, best: candidate });
    });
  }

  private rewound(walk: readonly LatLng[][]): boolean {
    return (
      walk.length < this.fed.length ||
      this.fed.some((fed, index) => {
        const segment = walk[index];
        const first = segment?.[0];
        return (
          !segment ||
          !first ||
          segment.length < fed.points ||
          first.latitude !== fed.first.latitude ||
          first.longitude !== fed.first.longitude
        );
      })
    );
  }

  private reset() {
    this.runs = [];
    this.fed = [];
    this.nearest = new Map();
    this.entry = null;
    this.hasLeftEntry = false;
  }
}

// keep-comment: the run's last points spanning at least the given length; empty when the run is shorter
function lastStretch(run: Metric[], metres: number): Metric[] {
  let length = 0;
  for (let i = run.length - 1; i > 0; i--) {
    const point = run[i];
    const before = run[i - 1];
    if (!point || !before) break;
    length += distance(before, point);
    if (length >= metres) return run.slice(i - 1);
  }
  return [];
}
