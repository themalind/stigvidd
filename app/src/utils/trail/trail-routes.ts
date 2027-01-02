// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { TrailStack, WalkedRoute, WalkedTrail } from "@/data/types";
import { pathOf } from "@/services/open-route-beneath";

// Each stack that shows a trail has its own copy of these routes, so a tap stays in that tab's history. keep-comment: the app's per-tab route pattern
export const TRAIL_STACK_ROUTES = {
  home: {
    trail: "/(tabs)/(home)/trail/[identifier]",
    follow: "/(tabs)/(home)/follow/[identifier]",
    guide: "/(tabs)/(home)/guide",
  },
  map: {
    trail: "/(tabs)/(map)/trail/[identifier]",
    follow: "/(tabs)/(map)/follow/[identifier]",
    guide: "/(tabs)/(map)/guide",
  },
  trails: {
    trail: "/(tabs)/trails/trail/[identifier]",
    follow: "/(tabs)/trails/follow/[identifier]",
    guide: "/(tabs)/trails/guide",
  },
  profile: {
    trail: "/(tabs)/(profile-stack)/trail/[identifier]",
    follow: "/(tabs)/(profile-stack)/follow/[identifier]",
    guide: "/(tabs)/(profile-stack)/guide",
  },
  events: {
    trail: "/(tabs)/events/trail/[identifier]",
    follow: "/(tabs)/events/follow/[identifier]",
    guide: "/(tabs)/events/guide",
  },
} as const satisfies Record<TrailStack, { trail: string; follow: string; guide: string }>;

// keep-comment: shared hikes are only on the profile tab
const SHARED_HIKE_ROUTES = {
  trail: "/(tabs)/(profile-stack)/shared-hike/[identifier]",
  follow: "/(tabs)/(profile-stack)/hike-follow/[identifier]",
} as const;

export type TrailStackRoutes = (typeof TRAIL_STACK_ROUTES)[TrailStack];

const STACK_SEGMENTS: Record<string, TrailStack> = {
  "(home)": "home",
  "(map)": "map",
  trails: "trails",
  "(profile-stack)": "profile",
  events: "events",
};

// keep-comment: the stack of the screen shown, from expo-router's segments ["(tabs)", "(home)", "follow", "[identifier]"]
export function stackOfSegments(segments: readonly string[]): TrailStack | undefined {
  const segment = segments[1];
  return segment === undefined ? undefined : STACK_SEGMENTS[segment];
}

// keep-comment: where a trail or a shared hike, and its map, open in a stack
export function routesOf({ isSharedHike }: WalkedRoute, stack: TrailStack) {
  return isSharedHike ? SHARED_HIKE_ROUTES : TRAIL_STACK_ROUTES[stack];
}

// keep-comment: a walked trail opens in the stack it was started in, its follow screen above its trail page
export function walkedTrailRoutes(trail: WalkedTrail): { follow: string; trail: string } {
  const routes = routesOf(trail, trail.stack);
  const identifier = encodeURIComponent(trail.identifier);
  // keep-comment: a shared hike's map takes what it is to walk from its params
  const query = trail.isSharedHike ? `?shared=1&name=${encodeURIComponent(trail.name)}` : "";
  return {
    follow: routes.follow.replace("[identifier]", identifier) + query,
    trail: routes.trail.replace("[identifier]", identifier),
  };
}

// keep-comment: the screen shown is the walked trail's follow screen; the path alone cannot tell home's from map's
export function isWalkedTrailFollow(trail: WalkedTrail, pathname: string, segments: readonly string[]): boolean {
  return stackOfSegments(segments) === trail.stack && pathOf(walkedTrailRoutes(trail).follow) === pathname;
}
