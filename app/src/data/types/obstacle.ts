// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

export interface UpdateTrailObstacleRequest {
  description: string;
  issueType: string;
  removedImageIdentifiers: string[];
  newImageUris: string[];
}

export interface CreateTrailObstacleRequest {
  description: string;
  issueType: string;
  trailIdentifier: string;
  incidentLongitude: number | null;
  incidentLatitude: number | null;
  clientRequestId: string;
  imageUris: string[];
}

export interface TrailObstacleImage {
  identifier: string;
  imageUrl: string;
}

export interface TrailObstacle {
  identifier: string;
  // keep-comment: null once the reporter has deleted their account
  userIdentifier: string | null;
  description: string;
  issueType: string;
  incidentLongitude?: number;
  incidentLatitude?: number;
  createdAt: string;
  solvedVotes?: TrailObstacleSolvedVote[];
  solvedVoteCount?: number;
  // keep-comment: optional because an API deployed before obstacle images sends none
  images?: TrailObstacleImage[];
}

export interface TrailObstacleSolvedVote {
  userIdentifier: string;
  trailObstacleIdentifier: string;
}
