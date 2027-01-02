// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { LatLng } from "./geo";

export interface HikeImage {
  identifier: string;
  imageUrl: string;
}

export interface Hike {
  identifier: string;
  name: string;
  hikeLength: number;
  duration: number;
  coordinates?: string;
  createdBy: string;
  gettingThere?: string;
  parkingInfo?: string;
  description?: string;
  createdAt: string;
  images: HikeImage[];
}

// keep-comment: one saved point; time is whole epoch ms, segment the recording segment it belongs to
export interface RecordedCoordinate extends LatLng {
  time: number;
  segment: number;
}

export interface CreateHikeRequest {
  name: string;
  hikeLength: number;
  duration: number;
  coordinates: RecordedCoordinate[];
  utcOffsetMinutes?: number;
  clientRequestId: string;
  // keep-comment: the trail walked with "Gå leden"; the server adds the hike to the user's progress on it
  trailIdentifier?: string;
  // keep-comment: the same for a shared hike walked with "Gå promenaden"
  sharedHikeIdentifier?: string;
}

export interface DeleteHikeRequest {
  hikeIdentifier: string;
  userIdentifier: string;
}

export interface UpdateHikeRequest {
  hikeIdentifier: string;
  // keep-comment: omitted or null leaves the name unchanged
  name?: string | null;
  parkingInfo: string | null;
  gettingThere: string | null;
  description: string | null;
}

export interface SharedHike {
  hikeIdentifier: string;
  hikeName: string;
  hikeLength: number;
  duration: number;
  coordinates: string;
  createdByName: string | null;
  sharedByName: string | null; // keep-comment: null once the sharer deleted their account
  sharedByIdentifier: string | null;
  sharedAt: string;
  gettingThere?: string;
  parkingInfo?: string;
  description?: string;
  allowResharing: boolean;
  images: HikeImage[];
}

export interface ReshareSharedHikeRequest {
  hikeIdentifier: string;
  reShareToNames: string[];
}

export interface ShareHikeRequest {
  hikeIdentifier: string;
  sharedWithNames: string[];
  allowResharing: boolean;
}

export interface ShareRecipient {
  identifier: string;
  nickName: string;
  sharedAt: string;
}

export interface OutgoingSharedHike {
  hikeIdentifier: string;
  hikeName: string;
  hikeLength: number;
  duration: number;
  coordinates: string;
  isOwnHike: boolean;
  imageUrl?: string | null;
  lastSharedAt: string;
  recipients: ShareRecipient[];
}

export interface IncomingSharedHike {
  hikeIdentifier: string;
  hikeName: string;
  hikeLength: number;
  duration: number;
  sharedByName: string | null;
  sharedByIdentifier: string | null;
  createdByName: string | null;
  sharedAt: string;
}
