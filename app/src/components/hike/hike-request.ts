// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { MAX_HIKE_NAME_LENGTH } from "@/constants/constants";
import { ActiveHike, CreateHikeRequest, WalkedTrail } from "@/data/types";
import { recordingRequestKey } from "./recording-request-key";
import { recomputeTrimmedHike, Trim, TrimmedHike } from "./trim-hike";

// keep-comment: the API rejects a hike with no distance or duration
export function canSaveHike({ distance, duration }: TrimmedHike): boolean {
  return distance > 0 && duration > 0;
}

export function hikeRequest(hike: ActiveHike, name: string, trimmed: TrimmedHike): CreateHikeRequest {
  return {
    name,
    hikeLength: trimmed.distance,
    duration: trimmed.duration,
    coordinates: trimmed.coordinates,
    utcOffsetMinutes: trimmed.utcOffsetMinutes,
    clientRequestId: recordingRequestKey(hike),
    ...(hike.trail?.isSharedHike
      ? { sharedHikeIdentifier: hike.trail.identifier }
      : { trailIdentifier: hike.trail?.identifier }),
  };
}

// keep-comment: a cut through an emoji leaves half of it, which the API cannot read
const HALF_EMOJI = /[\uD800-\uDBFF]$/;

// keep-comment: the walk under the trail's name, whole unless trimmed; null when there is too little of it to save
export function trailWalkRequest(
  hike: ActiveHike,
  trail: WalkedTrail,
  [first, last]: Trim = [0, Infinity],
): CreateHikeRequest | null {
  const kept = recomputeTrimmedHike(hike.segments, first, last);
  if (!canSaveHike(kept)) return null;
  const name = trail.name.slice(0, MAX_HIKE_NAME_LENGTH).replace(HALF_EMOJI, "").trim();
  return hikeRequest(hike, name, kept);
}
