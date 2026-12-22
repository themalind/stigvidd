// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { trailShortInfo } from "@/test/fixtures/trail";
import { hike as baseHike } from "@/test/fixtures/hike";
import { getAllHikesByUserId } from "@/api/hikes";
import { getAllTrails } from "@/api/trails";
import EventRoutePicker from "@/components/event/event-route-picker";
import { lengthOfPath } from "@/components/map/route-trimmer";
import { Hike } from "@/data/types";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent, waitFor } from "@testing-library/react-native";

const user = userEvent.setup();

const mockGetAllTrails = jest.mocked(getAllTrails);
const mockGetHikes = jest.mocked(getAllHikesByUserId);

jest.mock("@/api/trails");
jest.mock("@/api/hikes");

jest.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ isAuthenticated: true, logout: jest.fn() }),
}));

jest.mock("@/atoms/user-atoms", () => {
  const { atom } = jest.requireActual("jotai");
  return { stigviddUserAtom: atom({ data: { identifier: "me", nickName: "jag" } }) };
});

const TRAILS = [
  trailShortInfo({
    identifier: "t1",
    name: "Rya åsar",
    trailLength: 4.5,
    city: "Borås",
    accessibility: false,
    classification: 1,
  }),
  trailShortInfo({
    identifier: "t2",
    name: "Kypesjön runt",
    trailLength: 7,
    city: "Borås",
    accessibility: false,
    classification: 2,
  }),
];

const PATH = [
  { latitude: 57.72, longitude: 12.94 },
  { latitude: 57.721, longitude: 12.941 },
  { latitude: 57.722, longitude: 12.942 },
];

function hike(overrides: Partial<Hike> = {}) {
  return baseHike({
    identifier: "h1",
    name: "Kvällspromenad",
    hikeLength: 2.1,
    duration: 1800,
    coordinates: JSON.stringify(PATH),
    createdBy: "me",
    createdAt: "2026-10-01T10:00:00Z",
    images: [],
    ...overrides,
  });
}

const onPick = jest.fn();
const onDismiss = jest.fn();

async function show() {
  return renderWithProviders(<EventRoutePicker visible onDismiss={onDismiss} onPick={onPick} />);
}

async function showHikes() {
  await show();
  await user.press(screen.getByRole("tab", { name: "Mina promenader" }));
}

beforeEach(() => {
  mockGetAllTrails.mockResolvedValue(TRAILS);
  mockGetHikes.mockResolvedValue([]);
});

describe("trails", () => {
  it("picks a trail with its length in metres", async () => {
    await show();
    await screen.findByTestId("event-route-trail-t1");

    await user.press(screen.getByRole("button", { name: "Rya åsar Borås · 4,5 km" }));

    expect(onPick).toHaveBeenCalledWith({ kind: "trail", identifier: "t1", name: "Rya åsar", lengthMeters: 4500 });
  });

  it("narrows the list to what is searched for", async () => {
    await show();
    await screen.findByTestId("event-route-trail-t2");

    await user.type(screen.getByLabelText("Sök led"), "Kype");
    await waitFor(() => expect(screen.queryByTestId("event-route-trail-t1")).not.toBeOnTheScreen());
    expect(screen.getByTestId("event-route-trail-t2")).toBeOnTheScreen();
  });

  it("says so when no trail matches", async () => {
    await show();
    await screen.findByTestId("event-route-trail-t1");

    await user.type(screen.getByLabelText("Sök led"), "finns inte");

    expect(await screen.findByText("Inga leder matchar.")).toBeOnTheScreen();
  });

  it("says the trails could not be fetched", async () => {
    mockGetAllTrails.mockRejectedValue(new Error("offline"));
    await show();

    expect(await screen.findByText("Kunde inte hämta lederna.")).toBeOnTheScreen();
  });
});

describe("own hikes", () => {
  it("lists only hikes that have a route", async () => {
    mockGetHikes.mockResolvedValue([hike(), hike({ identifier: "h2", name: "Utan rutt", coordinates: undefined })]);
    await showHikes();
    await screen.findByTestId("event-route-hike-h1");

    expect(mockGetHikes).toHaveBeenCalledWith("me");
    expect(screen.getByTestId("event-route-hike-h1")).toBeOnTheScreen();
    expect(screen.queryByTestId("event-route-hike-h2")).not.toBeOnTheScreen();
  });

  it("says so when there is no hike with a route", async () => {
    mockGetHikes.mockResolvedValue([hike({ coordinates: undefined })]);
    await showHikes();

    expect(await screen.findByText("Du har inga sparade promenader med en rutt.")).toBeOnTheScreen();
  });

  it("says the hikes could not be fetched", async () => {
    mockGetHikes.mockRejectedValue(new Error("offline"));
    await showHikes();

    expect(await screen.findByText("Kunde inte hämta dina promenader.")).toBeOnTheScreen();
  });

  it("trims a hike before it is used, and uses the whole route by default", async () => {
    mockGetHikes.mockResolvedValue([hike()]);
    await showHikes();
    await screen.findByTestId("event-route-hike-h1");

    await user.press(screen.getByRole("button", { name: "Kvällspromenad 2,1 km" }));
    expect(onPick).not.toHaveBeenCalled();

    await user.press(screen.getByRole("button", { name: "Använd rutten" }));

    expect(onPick).toHaveBeenCalledWith({
      kind: "hike",
      identifier: "h1",
      name: "Kvällspromenad",
      trimStart: null,
      trimEnd: null,
      lengthMeters: lengthOfPath(PATH.map((point) => [point.longitude, point.latitude])),
    });
  });

  it("goes back from trimming to the list", async () => {
    mockGetHikes.mockResolvedValue([hike()]);
    await showHikes();
    await screen.findByTestId("event-route-hike-h1");
    await user.press(screen.getByRole("button", { name: "Kvällspromenad 2,1 km" }));

    await user.press(screen.getByText("Gå tillbaka"));

    expect(await screen.findByTestId("event-route-hike-h1")).toBeOnTheScreen();
    expect(screen.queryByTestId("event-trim-use")).not.toBeOnTheScreen();
  });
});
