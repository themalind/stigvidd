// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { EventPermissions, EventSummary, HikingEvent } from "@/data/types";

export const NO_PERMISSIONS: EventPermissions = {
  canEdit: false,
  canCancel: false,
  canDelete: false,
  canInvite: false,
  canJoin: false,
  canMarkInterested: false,
  canChangeRoles: false,
  canRemoveParticipants: false,
  canPinOrDeletePosts: false,
  canReadBoard: false,
  canPost: false,
};

export function hikingEvent(overrides: Partial<HikingEvent> = {}): HikingEvent {
  return {
    identifier: "e1",
    title: "Kvällsvandring Rya åsar",
    description: "Pannlampa behövs.",
    trailIdentifier: "t1",
    trailName: "Rya åsar runt",
    startsAt: "2026-11-05T17:30:00Z",
    participantCount: 3,
    interestedCount: 1,
    maxParticipants: 15,
    visibility: "Open",
    allowParticipantInvites: false,
    status: "Published",
    isPast: false,
    organizerNickName: "Artemis",
    hasPendingInvite: false,
    permissions: NO_PERMISSIONS,
    ...overrides,
  };
}

export function eventSummary(overrides: Partial<EventSummary> = {}): EventSummary {
  return {
    identifier: "e1",
    title: "Kvällsvandring",
    startsAt: "2026-11-05T17:30:00Z",
    visibility: "Open",
    status: "Published",
    participantCount: 2,
    unreadPostCount: 0,
    ...overrides,
  };
}
