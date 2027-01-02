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

// keep-comment: what is walked: a trail, or a hike someone has shared with the user
export type WalkedRoute = {
  identifier: string;
  isSharedHike?: boolean;
};

// keep-comment: the trail a recording walks ("Gå leden"), and the stack it was started in, whose follow screen shows it
export type WalkedTrail = WalkedRoute & {
  name: string;
  stack: TrailStack;
};

export type ActiveHike = {
  segments: Segment[];
  totalDistance: number;
  totalTime: number;
  // keep-comment: kept on the hike, not beside it, since every write of the stored recording spreads the hike
  trail?: WalkedTrail;
  // keep-comment: who started a trail walk; only they can save it or walk on, since another can sign in on the phone
  userId?: string;
  // keep-comment: reached when the walk stopped by itself at the trail's end, closed when the user has closed the celebration, passed when they walked on
  trailEnd?: "reached" | "closed" | "passed";
  // keep-comment: the time of the fix that stopped the walk, which can be later than its last saved point
  trailEndedAt?: number;
  // keep-comment: set when a trail walk has stopped by itself: waiting to be saved without a press, or saved and kept until its celebration is closed
  autoSave?: "waiting" | "saved";
  // keep-comment: what was recorded after the walk left the trail; never saved, but put back if the user walks on
  cutOff?: Segment;
};

export type MapMarkerFilter = {
  trails: boolean;
  contributions: boolean;
  swimming: boolean;
  shelters: boolean;
  firePits: boolean;
  accessibility: boolean;
};
