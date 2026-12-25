// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { ActiveHike, LatLng, Segment } from "@/data/types";

// keep-comment: one line per stored segment; only stored points, which are the ones the save sends and the server measures
export function recordedWalk(hike: ActiveHike, currentSegment: Segment | null): LatLng[][] {
  const finished = hike.segments.map((segment) => segment.coordinates.map((point) => point.data));
  if (!currentSegment) return finished;
  return [...finished, currentSegment.coordinates.map((point) => point.data)];
}

// keep-comment: whether the recording holds anything to save; an open segment still waiting for its first point does not
export function hasRecordedPoints(hike: ActiveHike, currentSegment: Segment | null): boolean {
  return hike.segments.length > 0 || (currentSegment?.coordinates.length ?? 0) > 0;
}
