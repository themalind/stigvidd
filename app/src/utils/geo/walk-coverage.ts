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
// keep-comment: a trail's end is often a car park or a sign, so one can turn away without having stood on its last point
const NEAR_PLACE_METRES = 50;
// keep-comment: this much farther away again, and this far from the trail, is turning away and not GPS scatter
const TURNED_AWAY_METRES = 20;
const LEFT_TRAIL_METRES = 30;
// keep-comment: a visit to a place is over this far from it
const WELL_AWAY_METRES = 100;
// keep-comment: this far from the trail the walk has left it, and is not on a detour to a café or a viewpoint
const GONE_METRES = 300;

export type OffTrail = { metres: number; position: LatLng; nearest: LatLng };

// keep-comment: a place where a lap can end, with how near the walk has come on this visit, at which of its points, and how near it is now
// keep-comment: wentAt is closestAt of a visit that is over, until the walk comes near again
type Visit = { place: Metric; closest: number; closestAt: number; metres: number; wentAt: number | null };

// keep-comment: a place where the walk may have ended, and how many of its points came before it went from there
// keep-comment: standing there, turning off the trail near it, gone far from the trail since, or going back along the trail
export type Stop = { place: Metric; points: number; how: "standing" | "turning" | "gone" | "back" };

export type WalkReading = { covered: Set<number>; offTrail: OffTrail | null };

// keep-comment: the pieces a recording covers, fed its points as they come; each new step looks only at the pieces around it
export class WalkCoverage {
  private runs: Metric[][] = [];
  private fed: { points: number; first: LatLng }[] = [];
  private nearest = new Map<number, { piece: Piece; best: Nearest }>();
  // keep-comment: the trail's point where the walk first came onto it
  entry: Metric | null = null;
  // keep-comment: where a lap can end: where the walk came onto the trail, and the trail's ends; empty until it has left where it came on
  private visits: Visit[] = [];
  private points = 0;
  // keep-comment: the walk's latest point on the trail, and how many points it had then
  private lastOnTrail: { point: Metric; points: number } | null = null;

  constructor(private readonly trail: TrailPieces) {}

  // keep-comment: a fresh reading per call; the React Compiler keys covered() on this instance (docs/notes/react-compiler-caches-method-calls-by-object-identity.md)
  measure(walk: readonly LatLng[][]): WalkReading {
    this.update(walk);
    return { covered: this.covered(), offTrail: this.offTrail() };
  }

  // keep-comment: the places where the walk may have ended, and how
  stops(reach: number): Stop[] {
    const last = this.runs.at(-1)?.at(-1);
    const { lastOnTrail } = this;
    if (!last || !lastOnTrail) return [];
    const standsAt = this.visits.filter(({ metres }) => metres <= reach);
    if (standsAt.length > 0) return standsAt.map(({ place }) => ({ place, points: this.points, how: "standing" }));

    const { points } = lastOnTrail;
    const hasLeft = !this.trail.isWithin(last, LEFT_TRAIL_METRES);
    const isGone = hasLeft && !this.trail.isWithin(last, GONE_METRES);
    return this.visits.flatMap(({ place, closest, metres, wentAt }): Stop[] => {
      if (isGone && distance(place, lastOnTrail.point) <= NEAR_PLACE_METRES) return [{ place, points, how: "gone" }];
      if (hasLeft && closest <= NEAR_PLACE_METRES && metres - closest >= TURNED_AWAY_METRES)
        return [{ place, points, how: "turning" }];
      return wentAt === null ? [] : [{ place, points: wentAt, how: "back" }];
    });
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

  private visit(point: Metric) {
    if (this.trail.isWithin(point, TOLERANCE_METRES)) {
      this.lastOnTrail = { point, points: this.points };
      this.entry ??= this.trail.nearestOnTrail(point, TOLERANCE_METRES)?.point ?? null;
    }
    if (!this.entry) return;
    if (this.visits.length === 0 && distance(this.entry, point) > NEAR_PLACE_METRES) {
      this.visits = [this.entry, ...this.trail.ends].map((place) => ({
        place,
        closest: Infinity,
        closestAt: 0,
        metres: Infinity,
        wentAt: null,
      }));
    }
    for (const visit of this.visits) {
      const metres = distance(visit.place, point);
      if (metres <= NEAR_PLACE_METRES) visit.wentAt = null;
      else if (metres > WELL_AWAY_METRES && visit.closest <= NEAR_PLACE_METRES) visit.wentAt = visit.closestAt;
      // keep-comment: a new visit once the walk has been well away
      if (visit.metres > WELL_AWAY_METRES || metres < visit.closest) {
        visit.closest = metres;
        visit.closestAt = this.points;
      }
      visit.metres = metres;
    }
  }

  private add(point: Metric) {
    this.points++;
    this.visit(point);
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
    this.visits = [];
    this.points = 0;
    this.lastOnTrail = null;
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
