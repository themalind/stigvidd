// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import {
  LatLng,
  Trail,
  TrailCard,
  TrailObstacle,
  TrailShortInfoResponse,
  UserFavoritesTrail,
  WalkedTrail,
} from "@/data/types";

// keep-comment: a trail being walked with "Gå leden"
export const RYA: WalkedTrail = { identifier: "rya", name: "Rya åsar", stack: "map" };

export function trail(overrides: Partial<Trail> = {}): Trail {
  return {
    identifier: "trail-1",
    name: "Kvarnstigen",
    trailLength: 4.2,
    classification: 2,
    accessibility: false,
    accessibilityInfo: "",
    trailSymbol: "",
    trailSymbolImage: "",
    description: "En stig längs ån.",
    fullDescription: "",
    city: "Borås",
    isVerified: true,
    trailImagesResponse: [],
    ...overrides,
  };
}

export function trailShortInfo(overrides: Partial<TrailShortInfoResponse> = {}): TrailShortInfoResponse {
  return {
    identifier: "t-1",
    name: "Kvarnstigen",
    trailLength: 4.2,
    accessibility: false,
    classification: 1,
    city: "Borås",
    averageRating: 0,
    ...overrides,
  };
}

export function trailCard(overrides: Partial<TrailCard> = {}): TrailCard {
  return {
    identifier: "t-1",
    name: "Kvarnstigen",
    trailLength: 3.5,
    classification: 1,
    isAccessible: false,
    averageRating: 0,
    ...overrides,
  };
}

export function savedTrail(overrides: Partial<UserFavoritesTrail> = {}): UserFavoritesTrail {
  return {
    identifier: "trail-1",
    name: "Kvarnstigen",
    trailLength: 4.2,
    city: "Borås",
    classification: 2,
    accessibility: false,
    startLatitude: 57.72,
    startLongitude: 12.94,
    ...overrides,
  };
}

export function trailObstacle(overrides: Partial<TrailObstacle> = {}): TrailObstacle {
  return {
    identifier: "o1",
    userIdentifier: "someone-else",
    description: "Ett träd ligger över spången.",
    issueType: "FallenTree",
    createdAt: "2026-04-12T08:30:00Z",
    solvedVotes: [],
    ...overrides,
  };
}

// keep-comment: a straight trail northwards, a point every 0.0001° (about 11 m), so no step reads as a GPS jump
export function north(from: number, to: number): LatLng[] {
  return Array.from({ length: Math.round((to - from) * 10_000) + 1 }, (_, i) => ({
    latitude: 57.7 + from + i / 10_000,
    longitude: 12.9,
  }));
}
