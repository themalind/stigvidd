// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { LatLng } from "@/data/types";
import { Metric } from "./local-metric-projection";
import { TOLERANCE_METRES, TrailPieces } from "./trail-pieces";
import { Stop, WalkCoverage } from "./walk-coverage";

// keep-comment: the backend's TrailProgress:CompletePercent
const COMPLETE_PERCENT = 90;
// keep-comment: as near a place as GPS can tell that one stands there; the farther when the fix is poor
const MIN_REACH_METRES = 15;
const MAX_REACH_METRES = 30;
// keep-comment: a stretch left this near a loop's start or where the walk came onto it, and longer than this, is still to be walked
const LEFT_NEAR_METRES = 40;
const STRETCH_LEFT_METRES = 20;
// keep-comment: a longer stretch beside what earlier walks covered is no gap between two walks, but left to walk
const MAX_GAP_METRES = 100;
// keep-comment: more than the GPS tolerance adds where a walk turns back, and less than walking on to well away covers
const NEW_SINCE_METRES = 35;

// keep-comment: what a walk is measured against: the trail's line and what earlier walks of the same lap covered
export type TrailGoal = { trailIdentifier: string; path: LatLng[]; coveredParts: LatLng[][] };

// keep-comment: tells when a walk has reached its trail's end: enough is covered, and it stands where a lap can end or has turned away from there
export class TrailEnd {
  readonly trailIdentifier: string;
  private readonly pieces: TrailPieces;
  private readonly stored: Set<number>;
  private readonly walked: WalkCoverage;
  private refused: { entry: Metric | null; keys: Set<string> } = { entry: null, keys: new Set() };

  constructor(goal: TrailGoal) {
    this.trailIdentifier = goal.trailIdentifier;
    this.pieces = new TrailPieces(goal.path);
    this.stored = this.pieces.storedCovered(goal.coveredParts);
    this.walked = new WalkCoverage(this.pieces);
  }

  // keep-comment: how many of the last segment's points belong to a walk that has reached the end, which leaves out the way from it; null until then
  // keep-comment: asked at each fix, with its accuracy; the share covered is counted only at an end, since it is the slow part
  pointsToEnd(walk: readonly LatLng[][], accuracy = 0): number | null {
    this.walked.update(walk);
    const stops = this.walked.stops(Math.min(MAX_REACH_METRES, Math.max(MIN_REACH_METRES, accuracy)));
    if (stops.length === 0) return null;

    const covered = new Set([...this.stored, ...this.walked.covered()]);
    if (this.pieces.percent(covered) < COMPLETE_PERCENT) return null;
    // keep-comment: a place left early in the walk is still among the stops, so each is tried
    for (const stop of stops) {
      const key = `${stop.points}:${stop.how}`;
      if (this.isRefused(key) || !this.canEndAt(stop, covered)) continue;
      const points = this.pointsToStop(stop, walk, covered);
      if (points !== null) return points;
      this.refused.keys.add(key);
    }
    return null;
  }

  // keep-comment: how many of a segment's points come before the walk left the trail for good; 0 when it was never on it
  pointsOnTrail(segment: readonly LatLng[]): number {
    const isOnTrail = (point: LatLng) => this.pieces.isWithin(this.pieces.projection.project(point), TOLERANCE_METRES);
    return segment.findLastIndex(isOnTrail) + 1;
  }

  // keep-comment: a cut covers no more later on, so a refused one is not measured again; a walk started over has another entry
  private isRefused(key: string): boolean {
    const { entry } = this.walked;
    if (this.refused.entry !== entry) this.refused = { entry, keys: new Set() };
    return this.refused.keys.has(key);
  }

  // keep-comment: how many of the last segment's points came before the stop; null when they make no whole walk
  private pointsToStop(stop: Stop, walk: readonly LatLng[][], covered: ReadonlySet<number>): number | null {
    const last = walk.at(-1) ?? [];
    const pointsBefore = walk.slice(0, -1).reduce((sum, segment) => sum + segment.length, 0);
    const points = stop.points - pointsBefore;
    if (points >= last.length) return last.length;

    // keep-comment: measured up to the stop itself, also when that was before a pause: a cut walk covers less than its points did in the whole walk
    const atStop = this.coveredBy(firstPoints(walk, stop.points));
    if (this.pieces.percent(atStop) < COMPLETE_PERCENT) return null;
    const isNewSince = this.pieces.metresOf(covered) - this.pieces.metresOf(atStop) > NEW_SINCE_METRES;
    return stop.how === "back" && isNewSince ? null : Math.max(1, points);
  }

  private coveredBy(walk: readonly LatLng[][]): Set<number> {
    return new Set([...this.stored, ...new WalkCoverage(this.pieces).measure(walk).covered]);
  }

  // keep-comment: whoever is far from the trail is not passing; on a loop the way back along it can be the way on
  private canEndAt({ place, how }: Stop, covered: ReadonlySet<number>): boolean {
    if (how === "gone") return true;
    if (how === "back") return !this.pieces.isLoop;
    return !this.isPassing(place, covered);
  }

  // keep-comment: a loop begun midway goes on past the trail's own start, as long as a stretch is left there or up to where the walk came onto it
  // keep-comment: a short stretch beside what earlier walks covered is a gap between two walks, and not on the way
  private isPassing(place: Metric, covered: ReadonlySet<number>): boolean {
    const { entry } = this.walked;
    if (!entry || place === entry || !this.pieces.isLoop) return false;
    return [entry, place]
      .flatMap((point) => this.pieces.leftNear(point, LEFT_NEAR_METRES, covered))
      .some(
        (stretch) =>
          stretch.metres > MAX_GAP_METRES ||
          (stretch.metres > STRETCH_LEFT_METRES && !this.pieces.borders(stretch, this.stored)),
      );
  }
}

function firstPoints(walk: readonly LatLng[][], count: number): LatLng[][] {
  let left = count;
  return walk.map((segment) => {
    const taken = segment.slice(0, left);
    left -= taken.length;
    return taken;
  });
}
