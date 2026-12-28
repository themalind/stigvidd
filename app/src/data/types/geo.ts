// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

// keep-comment: the wire format; the map uses GeoJSON [lng, lat] instead
export interface LatLng {
  latitude: number;
  longitude: number;
}

export type LocationData = {
  data: LatLng;
  timeStamp: number;
};

export type Segment = {
  coordinates: LocationData[];
  distance: number;
  startTime: number;
  endTime?: number;
};

// keep-comment: the tab stacks that show a trail; each has its own trail and follow screens
export type TrailStack = "home" | "map" | "trails" | "profile" | "events";

// keep-comment: the trail a recording walks ("Gå leden"), and the stack it was started in, whose follow screen shows it
export type WalkedTrail = {
  identifier: string;
  name: string;
  stack: TrailStack;
};

export type ActiveHike = {
  segments: Segment[];
  totalDistance: number;
  totalTime: number;
  // keep-comment: kept on the hike, not beside it, since every write of the stored recording spreads the hike
  trail?: WalkedTrail;
  // keep-comment: reached when the walk stopped by itself at the trail's end, passed when the user has closed the celebration or kept walking
  trailEnd?: "reached" | "passed";
};

export type MapMarkerFilter = {
  trails: boolean;
  contributions: boolean;
  swimming: boolean;
  shelters: boolean;
  firePits: boolean;
  accessibility: boolean;
};
