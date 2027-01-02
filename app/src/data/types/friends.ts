// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

export interface SearchFriendResult {
  identifier: string;
  nickName: string;
}

export interface FriendTitle {
  titleKey: string;
  // keep-comment: for the title of a whole area, which is named after it
  areaName: string | null;
}

export interface FriendResponse {
  identifier: string;
  nickName: string;
  note?: string | null;
  friendsSince?: string | null;
  // keep-comment: only when both the friend and the user show their titles; missing from an older server
  title?: FriendTitle | null;
}

export interface FriendReview {
  identifier: string;
  trailIdentifier: string;
  trailName: string;
  rating: number;
  text: string | null;
  createdAt: string;
}

export interface FriendPublishedTrail {
  identifier: string;
  name: string;
  trailLength: number;
  city: string;
  imageUrl: string | null;
  publishedAt: string;
}

export interface FriendProfile {
  reviews: FriendReview[];
  publishedTrails: FriendPublishedTrail[];
}

export interface FriendRequest {
  requesterIdentifier: string;
  requesterNickName: string;
  createdAt: string;
}

export interface OutgoingFriendRequest {
  receiverIdentifier: string;
  receiverNickName: string;
  createdAt: string;
}

export interface BlockedUser {
  identifier: string;
  nickName: string;
  blockedAt: string;
}
