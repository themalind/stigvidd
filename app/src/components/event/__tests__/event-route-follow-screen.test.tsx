// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { NO_PERMISSIONS, hikingEvent as baseHikingEvent } from "@/test/fixtures/event";
import { track } from "@/services/analytics";
import { getEvent } from "@/api/events";
import { waitFor } from "@testing-library/react-native";
import EventRouteFollowScreen from "@/components/event/event-route-follow-screen";
import { EventRoute } from "@/data/types";
import { logger } from "@/services/logger";
import { renderWithProviders } from "@/test/render";

const mockGetEvent = jest.mocked(getEvent);
const mockTrack = jest.mocked(track);

jest.mock("@/api/events");

jest.mock("@/services/analytics");

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ identifier: "e1" }),
}));

jest.mock("@/components/map/route-follow-view", () => ({
  __esModule: true,
  default: () => null,
}));

function hikingEvent(route: EventRoute | null) {
  return baseHikingEvent({
    identifier: "e1",
    title: "Kvällsvandring Rya åsar",
    description: "Pannlampa behövs.",
    trailIdentifier: null,
    trailName: null,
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
    permissions: { ...NO_PERMISSIONS },
    route,
  });
}

const READABLE = JSON.stringify([
  { latitude: 57.7, longitude: 12.9 },
  { latitude: 57.71, longitude: 12.91 },
]);

let warn: jest.SpyInstance;

beforeEach(() => {
  warn = jest.spyOn(logger, "warn");
});

async function show(route: EventRoute | null) {
  mockGetEvent.mockResolvedValue(hikingEvent(route));
  await renderWithProviders(<EventRouteFollowScreen />);
  await waitFor(() => expect(mockTrack).toHaveBeenCalled());
}

function unreadableWarnings() {
  return warn.mock.calls.filter(([message]) => message === "Event route unreadable");
}

it("counts a followed route without a warning when its path is readable", async () => {
  await show({ kind: "Own", coordinates: READABLE });

  expect(mockTrack).toHaveBeenCalledWith("event.route_followed", { hasRoute: true });
  expect(unreadableWarnings()).toHaveLength(0);
});

it("warns with the event when the route has coordinates that draw nothing", async () => {
  await show({ kind: "Own", coordinates: "inte json" });

  expect(mockTrack).toHaveBeenCalledWith("event.route_followed", { hasRoute: false });
  expect(unreadableWarnings()).toEqual([["Event route unreadable", { eventIdentifier: "e1" }]]);
});

it.each<[string, EventRoute | null]>([
  ["no route", null],
  ["a trail route, whose coordinates the API sends as null", { kind: "Trail", coordinates: null }],
])("counts %s without a warning", async (_label, route) => {
  await show(route);

  expect(mockTrack).toHaveBeenCalledWith("event.route_followed", { hasRoute: false });
  expect(unreadableWarnings()).toHaveLength(0);
});
