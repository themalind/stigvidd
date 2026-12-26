// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { adjacentPairs } from "@/utils/adjacent-pairs";
import { lngLat } from "./geojson";
import { LocalMetricProjection } from "./local-metric-projection";
import { closestOnSegment, distance } from "./trail-pieces";

export function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000; // Earth's radius in meters
  const toRad = (deg: number) => (deg * Math.PI) / 180;

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;

  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const NEAR_TRAIL_METRES = 500;

// keep-comment: measured to the line itself, since a straight stretch can have its points far apart
export function isNearTrail(
  userLat: number,
  userLon: number,
  trailCoords: GeoJSON.Position[],
  thresholdMeters: number = NEAR_TRAIL_METRES,
): boolean {
  const user = { latitude: userLat, longitude: userLon };
  const projection = LocalMetricProjection.centredOn([user]);
  const origin = projection.project(user);
  const trail = trailCoords.map((position) => {
    const [longitude, latitude] = lngLat(position);
    return projection.project({ latitude, longitude });
  });
  return (
    trail.some((point) => distance(origin, point) <= thresholdMeters) ||
    adjacentPairs(trail).some(([from, to]) => closestOnSegment(origin, from, to).metres <= thresholdMeters)
  );
}

interface Fix {
  latitude: number;
  longitude: number;
  accuracy: number | null;
}

// keep-comment: uncertain, not far, for a fix too coarse to tell: with approximate location on it can be kilometres off
export function nearnessToTrail(fix: Fix, trailCoords: GeoJSON.Position[]): "near" | "far" | "uncertain" {
  if (isNearTrail(fix.latitude, fix.longitude, trailCoords)) return "near";
  return (fix.accuracy ?? 0) > NEAR_TRAIL_METRES ? "uncertain" : "far";
}
