// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { hike as baseHike } from "@/test/fixtures/hike";
import { Hike } from "@/data/types";
import { trackAppState } from "@/test/app-state";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent } from "@testing-library/react-native";
import LatestHikeCard from "../latest-hike-card";

const user = userEvent.setup();

const mockNavigate = jest.fn();
jest.mock("expo-router", () => ({
  router: { navigate: (...args: unknown[]) => mockNavigate(...args) },
}));

function hike(overrides: Partial<Hike> = {}) {
  return baseHike({
    identifier: "hike-1",
    name: "Kvällspromenad",
    hikeLength: 4.2,
    duration: 5_400_000,
    createdBy: "user-1",
    createdAt: new Date().toISOString(),
    coordinates: JSON.stringify([
      { latitude: 57.72, longitude: 12.94 },
      { latitude: 57.73, longitude: 12.95 },
    ]),
    images: [],
    ...overrides,
  });
}

// The meta line is one string built from three formatters, and a wrong unit reads as plausible.
it("renders name, distance, duration and how long ago the walk was", async () => {
  await renderWithProviders(<LatestHikeCard hike={hike()} />);

  expect(screen.getByText("Kvällspromenad")).toBeOnTheScreen();
  expect(screen.getByText("4,2 km · 1,5 h · idag")).toBeOnTheScreen();
});

it("says yesterday once the app comes back the day after", async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 28, 20) });
  const comeBack = trackAppState();
  await renderWithProviders(<LatestHikeCard hike={hike()} />);

  jest.setSystemTime(new Date(2026, 11, 29, 8));
  await comeBack();

  expect(screen.getByText("4,2 km · 1,5 h · igår")).toBeOnTheScreen();
});

it("falls back to the absolute date once the walk is older than a month", async () => {
  await renderWithProviders(<LatestHikeCard hike={hike({ createdAt: "2026-01-15T08:30:00Z" })} />);

  expect(screen.getByText("4,2 km · 1,5 h · 2026-01-15")).toBeOnTheScreen();
});

// A hike with no fix has no route, and the card renders without handing the map an empty path.
it("renders no map when the hike has no coordinates", async () => {
  await renderWithProviders(<LatestHikeCard hike={hike({ coordinates: undefined })} />);

  expect(screen.getByText("Kvällspromenad")).toBeOnTheScreen();
  expect(screen.queryByTestId("maplibre-Map")).not.toBeOnTheScreen();
});

it("renders the map when the hike has a route", async () => {
  await renderWithProviders(<LatestHikeCard hike={hike()} />);

  expect(screen.getByTestId("maplibre-Map")).toBeOnTheScreen();
});

it("opens the walk in the home stack, so back returns to the home screen", async () => {
  await renderWithProviders(<LatestHikeCard hike={hike()} />);

  await user.press(screen.getByText("Kvällspromenad"));

  expect(mockNavigate).toHaveBeenCalledWith({
    pathname: "/(tabs)/(home)/hike/[identifier]",
    params: { identifier: "hike-1" },
  });
});
