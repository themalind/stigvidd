// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { Hike, HikeSubmission, IncomingSharedHike, LatLng, SharedHike } from "@/data/types";

export const WALK: LatLng[] = [
  { latitude: 57.72, longitude: 12.94 },
  { latitude: 57.73, longitude: 12.95 },
];

export function hike(overrides: Partial<Hike> = {}): Hike {
  return {
    identifier: "hike-1",
    name: "Kvällspromenad",
    hikeLength: 4.2,
    duration: 5_400_000,
    createdBy: "me",
    createdAt: "2026-05-04T18:00:00Z",
    coordinates: JSON.stringify(WALK),
    images: [],
    ...overrides,
  };
}

export function sharedHike(overrides: Partial<SharedHike> = {}): SharedHike {
  return {
    hikeIdentifier: "hike-1",
    hikeName: "Kvällspromenad",
    hikeLength: 4.2,
    duration: 5_400_000,
    coordinates: JSON.stringify(WALK),
    createdByName: "bertil",
    sharedByName: "bertil",
    sharedByIdentifier: "friend-1",
    sharedAt: "2026-05-04T18:00:00Z",
    allowResharing: true,
    images: [],
    ...overrides,
  };
}

export function incomingSharedHike(hikeIdentifier: string): IncomingSharedHike {
  return {
    hikeIdentifier,
    hikeName: "Kvällspromenad",
    hikeLength: 4.2,
    duration: 5_400_000,
    sharedByName: "bertil",
    sharedByIdentifier: "friend-1",
    createdByName: "bertil",
    sharedAt: "2026-05-04T18:00:00Z",
  };
}

export function hikeSubmission(overrides: Partial<HikeSubmission> = {}): HikeSubmission {
  return {
    identifier: "s1",
    name: "Kvällsrunda",
    trailLength: 4.9,
    status: "Pending",
    createdAt: "2026-10-15T10:00:00Z",
    likeCount: 0,
    ...overrides,
  };
}
