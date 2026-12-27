// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { LatLng } from "@/data/types";
import { useTrailProgress } from "@/hooks/achievements/useTrailProgress";
import CoordinateParser from "@/utils/geo/coordinate-parser";
import { lngLat } from "@/utils/geo/geojson";
import { TrailCoverageResult, TrailPieces } from "@/utils/geo/trail-pieces";
import { OffTrail, WalkCoverage } from "@/utils/geo/walk-coverage";
import { useMemo } from "react";
import { useTrailCoordinates } from "./useTrailCoordinates";

// keep-comment: the backend's TrailProgress:CompletePercent
const COMPLETE_PERCENT = 90;

// keep-comment: finished: enough of the trail is covered, and the walk stands where a lap can end
export type TrailWalkCoverage = TrailCoverageResult & { offTrail: OffTrail | null; finished: boolean };

// keep-comment: how much of the trail this lap covers with the walk so far; null until the trail and its progress have loaded
export function useTrailWalkCoverage(trailIdentifier: string, walk: readonly LatLng[][]): TrailWalkCoverage | null {
  const { data: coordinates } = useTrailCoordinates(trailIdentifier);
  const { progressQuery } = useTrailProgress(trailIdentifier);
  const storedParts = progressQuery.data?.coveredParts;

  const pieces = useMemo(() => {
    if (!coordinates) return null;
    const positions = CoordinateParser({ data: coordinates.coordinates, identifier: trailIdentifier });
    return new TrailPieces(
      positions.map((position) => {
        const [longitude, latitude] = lngLat(position);
        return { latitude, longitude };
      }),
    );
  }, [coordinates, trailIdentifier]);

  const stored = useMemo(
    () => (pieces && storedParts ? pieces.storedCovered(storedParts) : null),
    [pieces, storedParts],
  );

  // keep-comment: one per trail; it keeps what it has measured, so each new point costs only the pieces around it
  const coverage = useMemo(() => (pieces ? new WalkCoverage(pieces) : null), [pieces]);

  const reading = useMemo(() => coverage?.measure(walk) ?? null, [coverage, walk]);

  return useMemo(() => {
    if (!pieces || !stored || !reading) return null;
    const result = pieces.result(new Set([...stored, ...reading.covered]));
    return {
      ...result,
      offTrail: reading.offTrail,
      finished: result.percent >= COMPLETE_PERCENT && reading.arrived,
    };
  }, [pieces, stored, reading]);
}
