// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { ActiveHike, LatLng, LocationData, Segment } from "@/data/types";
import { adjacentPairs } from "@/utils/adjacent-pairs";
import { getDistance } from "geolib";

// keep-comment: one line per stored segment; only stored points, which are the ones the save sends and the server measures
export function recordedWalk(hike: ActiveHike, currentSegment: Segment | null): LatLng[][] {
  const finished = hike.segments.map((segment) => segment.coordinates.map((point) => point.data));
  if (!currentSegment) return finished;
  return [...finished, currentSegment.coordinates.map((point) => point.data)];
}

// keep-comment: metres along one segment's points
export function walkedDistance(points: LocationData[]): number {
  return adjacentPairs(points).reduce((sum, [from, to]) => sum + getDistance(from.data, to.data), 0);
}

// keep-comment: whether a trail walk is still where it stopped, at the trail's end
export function isStoppedAtTrailEnd({ trailEnd }: ActiveHike): boolean {
  return trailEnd === "reached" || trailEnd === "closed";
}

// keep-comment: another user can sign in on the phone; a walk without a user was started before they were stored
export function isOwnWalk(hike: Pick<ActiveHike, "userId">, userId: string | undefined): boolean {
  return hike.userId === undefined || hike.userId === userId;
}

// keep-comment: whether the recording holds anything to save; an open segment still waiting for its first point does not
export function hasRecordedPoints(hike: ActiveHike, currentSegment: Segment | null): boolean {
  return hike.segments.length > 0 || (currentSegment?.coordinates.length ?? 0) > 0;
}
