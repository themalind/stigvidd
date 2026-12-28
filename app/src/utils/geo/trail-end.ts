// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { LatLng } from "@/data/types";
import { TrailPieces } from "./trail-pieces";
import { WalkCoverage } from "./walk-coverage";

// keep-comment: the backend's TrailProgress:CompletePercent
const COMPLETE_PERCENT = 90;

// keep-comment: what a walk is measured against: the trail's line and what earlier walks of the same lap covered
export type TrailGoal = { trailIdentifier: string; path: LatLng[]; coveredParts: LatLng[][] };

// keep-comment: tells when a walk has reached its trail's end: enough is covered, and it stands where a lap can end
export class TrailEnd {
  readonly trailIdentifier: string;
  private readonly pieces: TrailPieces;
  private readonly stored: Set<number>;
  private readonly walked: WalkCoverage;

  constructor(goal: TrailGoal) {
    this.trailIdentifier = goal.trailIdentifier;
    this.pieces = new TrailPieces(goal.path);
    this.stored = this.pieces.storedCovered(goal.coveredParts);
    this.walked = new WalkCoverage(this.pieces);
  }

  // keep-comment: asked at each fix; the share covered is counted only near an end, since it is the slow part
  isReached(walk: readonly LatLng[][]): boolean {
    this.walked.update(walk);
    if (!this.walked.arrived()) return false;
    return this.pieces.percent(new Set([...this.stored, ...this.walked.covered()])) >= COMPLETE_PERCENT;
  }
}
