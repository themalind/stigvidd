// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

// Every React Query key in the app. A key without its last ids matches all queries that start with it.
// keep-comment: userId is the Keycloak id, userIdentifier is Stigvidd's own
export const queryKeys = {
  user: {
    current: (userId?: string) => ["currentUser", userId],
    favorites: (userId?: string) => ["userFavorites", userId],
    wishlist: (userId?: string) => ["userWishlist", userId],
    searches: ["users", "search"],
    search: (userId: string | undefined, query: string) => ["users", "search", userId, query],
    blocks: ["blocks"],
  },
  friends: {
    all: ["friends"],
    list: (userId?: string) => ["friends", userId],
    allIncoming: ["friends", "incoming"],
    incoming: (userId?: string) => ["friends", "incoming", userId],
    outgoing: ["friends", "outgoing"],
    profile: (userIdentifier?: string, friendIdentifier?: string) => [
      "friends",
      "profile",
      userIdentifier,
      friendIdentifier,
    ],
  },
  hikes: {
    all: ["hikes"],
    list: (userIdentifier?: string) => ["hikes", userIdentifier],
    route: (hikeIdentifier: string) => ["hike-route", hikeIdentifier],
  },
  hikeSubmissions: {
    all: ["hikeSubmissions"],
    list: (userIdentifier?: string) => ["hikeSubmissions", userIdentifier],
  },
  sharedHikes: {
    all: ["shared-hikes"],
    list: (userIdentifier?: string) => ["shared-hikes", userIdentifier],
    allIncoming: ["shared-hikes", "incoming"],
    incoming: (userId?: string) => ["shared-hikes", "incoming", userId],
    incomingDetail: (hikeIdentifier: string | null) => ["incoming-hike-detail", hikeIdentifier],
    allOutgoing: ["shared-hikes", "outgoing"],
    outgoing: (userIdentifier?: string) => ["shared-hikes", "outgoing", userIdentifier],
  },
  trails: {
    list: ["trailList", "trailsWithShortInfo"],
    markers: ["trails", "markers"],
    popular: (latitude?: number, longitude?: number) => ["trails", "popular", latitude, longitude],
    allPopularContributions: ["trails", "popular-contributions"],
    popularContributions: (latitude?: number, longitude?: number) => [
      "trails",
      "popular-contributions",
      latitude,
      longitude,
    ],
    allDetails: ["trail"],
    detail: (trailIdentifier?: string) => ["trail", trailIdentifier],
    coordinates: (trailIdentifier?: string) => ["cords", trailIdentifier],
    like: (trailIdentifier: string, userId?: string) => ["trailLike", trailIdentifier, userId],
  },
  reviews: {
    all: ["reviews"],
    ofTrail: (trailIdentifier?: string) => ["reviews", trailIdentifier],
    list: (trailIdentifier: string, userId?: string) => ["reviews", trailIdentifier, userId],
    writtenByAnyone: (trailIdentifier: string) => ["review-exists", trailIdentifier],
    written: (trailIdentifier: string, userIdentifier?: string) => ["review-exists", trailIdentifier, userIdentifier],
  },
  obstacles: {
    all: ["obstacles"],
    ofTrail: (trailIdentifier: string) => ["obstacles", trailIdentifier],
    list: (trailIdentifier?: string, userId?: string) => ["obstacles", trailIdentifier, userId],
    issueTypes: ["issueTypes", "obstacle"],
  },
  // keep-comment: index 2 is the event's identifier or the user's id, and two callers read it there
  events: {
    all: ["events"],
    allFeeds: ["events", "feed"],
    feed: (userId: string | undefined, search: object) => ["events", "feed", userId, search],
    allMine: ["events", "mine"],
    mine: (userId: string | undefined, past: boolean, search: object) => ["events", "mine", userId, past, search],
    allInvitations: ["events", "invitations"],
    organizer: (organizerIdentifier?: string, userId?: string) => ["events", "organizer", organizerIdentifier, userId],
    invitations: (userId?: string) => ["events", "invitations", userId],
    detailForAnyone: (eventIdentifier?: string) => ["events", "detail", eventIdentifier],
    detail: (eventIdentifier?: string, userId?: string) => ["events", "detail", eventIdentifier, userId],
    participantsForAnyone: (eventIdentifier?: string) => ["events", "participants", eventIdentifier],
    participants: (eventIdentifier?: string, userId?: string) => ["events", "participants", eventIdentifier, userId],
    boardForAnyone: (eventIdentifier?: string) => ["events", "board", eventIdentifier],
    board: (eventIdentifier?: string, userId?: string) => ["events", "board", eventIdentifier, userId],
  },
  areas: {
    list: (latitude?: number, longitude?: number) => ["cityAreas", latitude, longitude],
    detail: (areaIdentifier: string) => ["cityArea", areaIdentifier],
  },
  facilities: {
    markers: ["facilities", "markers"],
  },
  achievements: {
    all: ["achievements"],
    settings: ["achievements", "settings"],
    badges: ["achievements", "badges"],
    unseen: ["achievements", "unseen"],
    trails: ["achievements", "trails"],
    // keep-comment: of a trail or a shared hike; their identifiers are never the same
    trailProgress: (identifier: string) => ["achievements", "trails", identifier, "progress"],
  },
  reports: {
    reasons: ["reportReasons"],
  },
  location: {
    // keep-comment: an in-app grant must invalidate this; no focus event or remount happens then
    user: ["userLocation"],
    cityName: (latitude?: number, longitude?: number) => ["reverseGeocode", latitude, longitude],
    weather: (latitude?: number, longitude?: number) => ["weather", latitude, longitude],
  },
} as const;
