// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { LocationData, Segment } from "@/data/types";
import { StoredHikeState } from "@/services/location-task";

export const NOW = 1_757_000_000_000;

export function fix(timeStamp: number, latitude = 57.72, longitude = 12.94): LocationData {
  return { data: { latitude, longitude }, timeStamp };
}

export function segment(overrides: Partial<Segment> = {}): Segment {
  return { coordinates: [], distance: 0, startTime: NOW - 60_000, ...overrides };
}

export function storedHike(overrides: Partial<StoredHikeState> = {}): StoredHikeState {
  return {
    isTracking: false,
    hike: { segments: [], totalDistance: 0, totalTime: 0 },
    currentSegment: null,
    ...overrides,
  };
}
