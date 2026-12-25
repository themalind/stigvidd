// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { cityArea } from "@/test/fixtures/area";
import { getAreas } from "@/api/areas";
import { resetNavigationGuard } from "@/utils/navigation";
import { trailListSourceAtom } from "@/atoms/trail-list-atoms";
import NearbyAreas from "@/components/home/nearby-areas";
import { FacilityType } from "@/data/types";
import { settle } from "@/test/flush";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent, within } from "@testing-library/react-native";

const user = userEvent.setup();

const mockGetAreas = jest.mocked(getAreas);
jest.mock("@/api/areas");

let mockLocation: { data?: { latitude: number; longitude: number; isFallback: boolean }; isPending: boolean };
jest.mock("@/hooks/location/useUserLocation", () => ({ useUserLocation: () => mockLocation }));

const mockNavigate = jest.fn();
const mockOpenTabStart = jest.fn();
jest.mock("@/hooks/useOpenTabStart", () => ({ useOpenTabStart: () => mockOpenTabStart }));

jest.mock("expo-router", () => ({ router: { navigate: (...args: unknown[]) => mockNavigate(...args) } }));

function area(identifier: string, name: string, distanceKm: number | null) {
  return cityArea({
    identifier,
    name,
    distanceKm,
    facilities: [{ identifier: "f", name: "", facilityType: FacilityType.SwimmingArea, isAccessible: false }],
    trails: [
      { identifier: "t1", name: "", trailLength: 3, classification: 1, averageRating: 0 },
      { identifier: "t2", name: "", trailLength: 4, classification: 1, averageRating: 0 },
    ],
  });
}

beforeEach(() => {
  mockLocation = { data: { latitude: 57.721, longitude: 12.94, isFallback: false }, isPending: false };
});

it("shows the destinations within the nearby radius, nearest first, with distance and summary", async () => {
  mockGetAreas.mockResolvedValue([
    area("rya", "Rya åsar", 2.3),
    area("almenas", "Almenäs", 4.8),
    area("far", "Långt bort", 80),
  ]);
  await renderWithProviders(<NearbyAreas />);
  await screen.findByTestId("home-areas");

  expect(mockGetAreas).toHaveBeenCalledWith(57.72, 12.94);
  expect(screen.getByText("Utflyktsmål nära dig")).toBeOnTheScreen();
  expect(screen.getByTestId("area-row-rya")).toBeOnTheScreen();
  expect(screen.getByTestId("area-row-almenas")).toBeOnTheScreen();
  expect(screen.queryByTestId("area-row-far")).not.toBeOnTheScreen();
  expect(screen.getByText("2,3 km")).toBeOnTheScreen();
  expect(screen.getAllByText("Borås · 2 leder")).toHaveLength(2);
  expect(screen.getAllByLabelText("Bad")).toHaveLength(2);
});

it("shows the popular destinations when none is nearby", async () => {
  mockGetAreas.mockImplementation((latitude?: number) =>
    Promise.resolve(latitude === undefined ? [area("kiruna", "Kiruna", null)] : [area("far", "Långt bort", 80)]),
  );
  await renderWithProviders(<NearbyAreas />);
  await screen.findByTestId("area-row-kiruna");

  expect(screen.getByText("Populära utflyktsmål")).toBeOnTheScreen();
  expect(screen.queryByTestId("area-row-far")).not.toBeOnTheScreen();
});

it("asks without a position for the Borås fallback and calls them popular", async () => {
  mockLocation = { data: { latitude: 57.721, longitude: 12.94, isFallback: true }, isPending: false };
  mockGetAreas.mockResolvedValue([area("rya", "Rya åsar", null)]);
  await renderWithProviders(<NearbyAreas />);
  await screen.findByTestId("home-areas");

  expect(mockGetAreas.mock.calls).toEqual([[undefined, undefined]]);
  expect(screen.getByText("Populära utflyktsmål")).toBeOnTheScreen();
});

it("shows at most three destinations as rows", async () => {
  mockGetAreas.mockResolvedValue([area("a", "A", 1), area("b", "B", 2), area("c", "C", 3), area("d", "D", 4)]);
  await renderWithProviders(<NearbyAreas />);
  await screen.findByTestId("area-row-a");

  expect(within(screen.getByTestId("home-areas-list")).getAllByRole("button")).toHaveLength(3);
  expect(screen.queryByTestId("area-row-d")).not.toBeOnTheScreen();
});

// keep-comment: a destination stays in the home stack, while the whole list lives in the trails tab
it("opens a destination at home and the whole list in the trails tab", async () => {
  mockGetAreas.mockResolvedValue([area("rya", "Rya åsar", 2.3)]);
  const { store } = await renderWithProviders(<NearbyAreas />);
  await screen.findByTestId("area-row-rya");

  await user.press(screen.getByRole("button", { name: "Rya åsar 2,3 km Borås · 2 leder Bad" }));
  resetNavigationGuard();
  await user.press(screen.getByRole("link", { name: "Visa alla" }));

  expect(mockNavigate).toHaveBeenCalledWith({
    pathname: "/(tabs)/(home)/area/[identifier]",
    params: { identifier: "rya" },
  });
  expect(mockOpenTabStart).toHaveBeenCalledWith("/(tabs)/trails");
  expect(store.get(trailListSourceAtom)).toBe("areas");
});

it("marks an example picture on a tile", async () => {
  mockGetAreas.mockResolvedValue([{ ...area("rya", "Rya åsar", 2.3), imageUrl: "https://media.example/mock/rya.jpg" }]);
  await renderWithProviders(<NearbyAreas />);
  await screen.findByTestId("area-row-rya");

  expect(within(screen.getByTestId("area-row-rya")).getByTestId("example-image-overlay")).toBeOnTheScreen();
});

it("waits for the position before asking", async () => {
  mockLocation = { isPending: true };
  mockGetAreas.mockResolvedValue([]);
  await renderWithProviders(<NearbyAreas />);
  await settle();

  expect(mockGetAreas).not.toHaveBeenCalled();
  expect(screen.queryByTestId("home-areas")).not.toBeOnTheScreen();
});

it("offers a retry when the destinations cannot be loaded", async () => {
  mockGetAreas.mockRejectedValue(new Error("down"));
  await renderWithProviders(<NearbyAreas />);
  await screen.findByTestId("home-areas-error");

  expect(screen.getByText("Kunde inte hämta utflyktsmålen just nu.")).toBeOnTheScreen();
});
