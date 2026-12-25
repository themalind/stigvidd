// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { queryKeys } from "@/constants/query-keys";
import { partialMatchKey, QueryKey } from "@tanstack/react-query";

const { events, friends, hikes, hikeSubmissions, obstacles, reviews, sharedHikes, trails, user } = queryKeys;

const queries = {
  userSearch: user.search("u1", "ann"),
  friendList: friends.list("u1"),
  friendsIncoming: friends.incoming("u1"),
  friendsOutgoing: friends.outgoing,
  friendProfile: friends.profile("me", "f1"),
  hikeList: hikes.list("me"),
  hikeRoute: hikes.route("h1"),
  submissions: hikeSubmissions.list("me"),
  sharedList: sharedHikes.list("me"),
  sharedIncoming: sharedHikes.incoming("u1"),
  sharedOutgoing: sharedHikes.outgoing("me"),
  trailList: trails.list,
  trailMarkers: trails.markers,
  popularTrails: trails.popular(57.7, 12.9),
  popularContributions: trails.popularContributions(57.7, 12.9),
  trailDetail: trails.detail("t1"),
  trailLike: trails.like("t1", "u1"),
  reviewList: reviews.list("t1", "u1"),
  reviewWritten: reviews.written("t1", "me"),
  obstacleList: obstacles.list("t1", "u1"),
  eventFeed: events.feed("u1", {}),
  myEvents: events.mine("u1", false, {}),
  organizerEvents: events.organizer("o1", "u1"),
  invitations: events.invitations("u1"),
  eventDetail: events.detail("e1", "u1"),
  participants: events.participants("e1", "u1"),
  board: events.board("e1", "u1"),
};

type QueryName = keyof typeof queries;

const refreshes: [name: string, refreshed: QueryKey, reached: QueryName[]][] = [
  ["user.searches", user.searches, ["userSearch"]],
  ["friends.all", friends.all, ["friendList", "friendsIncoming", "friendsOutgoing", "friendProfile"]],
  ["friends.allIncoming", friends.allIncoming, ["friendsIncoming"]],
  ["hikes.all", hikes.all, ["hikeList"]],
  ["hikeSubmissions.all", hikeSubmissions.all, ["submissions"]],
  ["sharedHikes.all", sharedHikes.all, ["sharedList", "sharedIncoming", "sharedOutgoing"]],
  ["sharedHikes.allIncoming", sharedHikes.allIncoming, ["sharedIncoming"]],
  ["sharedHikes.allOutgoing", sharedHikes.allOutgoing, ["sharedOutgoing"]],
  ["trails.allPopularContributions", trails.allPopularContributions, ["popularContributions"]],
  ["trails.allDetails", trails.allDetails, ["trailDetail"]],
  ["reviews.all", reviews.all, ["reviewList"]],
  ["reviews.ofTrail", reviews.ofTrail("t1"), ["reviewList"]],
  ["reviews.writtenByAnyone", reviews.writtenByAnyone("t1"), ["reviewWritten"]],
  ["obstacles.all", obstacles.all, ["obstacleList"]],
  ["obstacles.ofTrail", obstacles.ofTrail("t1"), ["obstacleList"]],
  [
    "events.all",
    events.all,
    ["eventFeed", "myEvents", "organizerEvents", "invitations", "eventDetail", "participants", "board"],
  ],
  ["events.allFeeds", events.allFeeds, ["eventFeed"]],
  ["events.allMine", events.allMine, ["myEvents"]],
  ["events.allInvitations", events.allInvitations, ["invitations"]],
  ["events.detailForAnyone", events.detailForAnyone("e1"), ["eventDetail"]],
  ["events.participantsForAnyone", events.participantsForAnyone("e1"), ["participants"]],
  ["events.boardForAnyone", events.boardForAnyone("e1"), ["board"]],
];

it.each(refreshes)("refreshing %s reaches its own queries and no others", (_name, refreshed, reached) => {
  const matched = Object.entries(queries).filter(([, key]) => partialMatchKey(key, refreshed));

  expect(matched.map(([name]) => name)).toEqual(reached);
});

// Two users on one device must not share the answer.
it("keeps each user's answer to whether they reviewed a trail apart", () => {
  expect(reviews.written("t1", "me")).not.toEqual(reviews.written("t1", "someone-else"));
});
