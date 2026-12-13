// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { cityArea } from "@/test/fixtures/area";
import { track } from "@/services/analytics";
import { getAreas } from "@/api/areas";
import { FacilityType } from "@/data/types";
import { logger } from "@/services/logger";
import { getByType } from "@/test/composites";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent, waitFor } from "@testing-library/react-native";
import { Image } from "expo-image";
import { StyleSheet } from "react-native";
import AreaList from "../area-list";
import { TRAILS_TAB_AREA_ROUTES } from "../area-routes";

const user = userEvent.setup();

const AreaListScreen = () => <AreaList routes={TRAILS_TAB_AREA_ROUTES} />;

const mockGetAreas = jest.mocked(getAreas);
jest.mock("@/api/areas");

let mockLocation: { data?: { latitude: number; longitude: number; isFallback: boolean }; isPending: boolean };
jest.mock("@/hooks/location/useUserLocation", () => ({ useUserLocation: () => mockLocation }));

const mockNavigate = jest.fn();
jest.mock("expo-router", () => ({
  router: { navigate: (...args: unknown[]) => mockNavigate(...args), back: jest.fn() },
  useRouter: () => ({ navigate: mockNavigate, back: jest.fn(), canGoBack: () => true }),
}));

const mockTrack = jest.mocked(track);
jest.mock("@/services/analytics");

function area(identifier: string, name: string, municipality: string, distanceKm: number | null, facilityType = 0) {
  const facilities = facilityType
    ? [{ identifier: `f-${identifier}`, name: "", facilityType, isAccessible: false }]
    : [];
  return cityArea({ identifier, name, municipality, distanceKm, facilities });
}

// keep-comment: the API's order, nearest first
const AREAS = [
  area("rya", "Rya åsar", "Borås", 2.3, FacilityType.Shelter),
  area("asunden", "Åsunden", "Ulricehamn", 27, FacilityType.SwimmingArea),
  area("almenas", "Almenäs", "Borås", 4.8, FacilityType.SwimmingArea),
];

function rows() {
  return screen
    .getAllByTestId(/^area-row-(?!distance|thumbnail)/)
    .map((row) => row.props.testID.replace("area-row-", ""));
}

async function show() {
  await renderWithProviders(<AreaListScreen />);
  await screen.findByTestId("area-row-rya");
}

beforeEach(() => {
  mockLocation = { data: { latitude: 57.721, longitude: 12.94, isFallback: false }, isPending: false };
  mockGetAreas.mockResolvedValue(AREAS);
});

it("lists the destinations nearest first with their distance", async () => {
  await show();

  expect(mockGetAreas).toHaveBeenCalledWith(57.72, 12.94);
  expect(rows()).toEqual(["rya", "asunden", "almenas"]);
  expect(screen.getByTestId("area-row-distance-rya")).toHaveTextContent("2,3 km");
  expect(screen.getByText("Närmast")).toBeOnTheScreen();
});

// keep-comment: a percentage height let Android size the row by the photo, a whole screen tall
it("lets the text, not the photo, set a row's height", async () => {
  mockGetAreas.mockResolvedValue([
    { ...area("rya", "Rya åsar", "Borås", 2.3), imageUrl: "https://media.example/rya.jpg" },
  ]);
  await show();

  const thumbnail = screen.getByTestId("area-row-thumbnail-rya");
  const photo = getByType(Image);

  expect(StyleSheet.flatten(thumbnail.props.style)).toEqual({ width: 84, alignSelf: "stretch" });
  expect(StyleSheet.flatten(photo.props.style)).toMatchObject({ position: "absolute", top: 0, bottom: 0 });
});

it("groups A–Ö by municipality", async () => {
  await show();

  await user.press(screen.getByRole("button", { name: "A–Ö" }));

  expect(rows()).toEqual(["almenas", "rya", "asunden"]);
  expect(screen.getByText("Borås · 2")).toBeOnTheScreen();
  expect(screen.getByText("Ulricehamn · 1")).toBeOnTheScreen();
});

it("narrows by search, municipality and feature, and says when nothing is left", async () => {
  await show();

  await user.type(screen.getByLabelText("Sök område eller sjö"), "almenas");
  expect(rows()).toEqual(["almenas"]);

  await user.clear(screen.getByLabelText("Sök område eller sjö"));
  await user.press(screen.getByRole("button", { name: "Alla kommuner" }));
  await user.press(screen.getByRole("menuitem", { name: "Ulricehamn" }));
  expect(rows()).toEqual(["asunden"]);

  await user.press(screen.getByRole("button", { name: "Vindskydd" }));
  expect(screen.queryAllByTestId(/^area-row-/)).toHaveLength(0);
  expect(screen.getByTestId("area-list-empty")).toBeOnTheScreen();
});

it("counts the list it showed and how it was sorted", async () => {
  await show();

  expect(mockTrack).toHaveBeenCalledWith("area.list_viewed", { sort: "distance", count: 3 });
});

it("warns when the list loads empty", async () => {
  const warn = jest.spyOn(logger, "warn");
  mockGetAreas.mockResolvedValue([]);
  await renderWithProviders(<AreaListScreen />);
  await waitFor(() => expect(mockTrack).toHaveBeenCalled());

  expect(mockTrack).toHaveBeenCalledWith("area.list_viewed", { sort: "popularity", count: 0 });
  expect(warn).toHaveBeenCalledWith("Area list loaded empty", { hasPosition: false });
});

it("calls the first sort popular without a position", async () => {
  mockLocation = { data: { latitude: 57.721, longitude: 12.94, isFallback: true }, isPending: false };
  await show();

  expect(mockGetAreas).toHaveBeenCalledWith(undefined, undefined);
  expect(screen.getByText("Populärast")).toBeOnTheScreen();
});

it("keeps calling the kept popular list popular while the position's list loads", async () => {
  mockLocation = { data: { latitude: 57.721, longitude: 12.94, isFallback: true }, isPending: false };
  mockGetAreas.mockResolvedValue(AREAS.map((a) => ({ ...a, distanceKm: null })));
  const rendered = await renderWithProviders(<AreaListScreen />);
  await screen.findByTestId("area-row-rya");

  mockLocation = { data: { latitude: 57.721, longitude: 12.94, isFallback: false }, isPending: false };
  mockGetAreas.mockReturnValue(new Promise(() => {}));
  await rendered.rerender(<AreaListScreen />);

  expect(mockGetAreas).toHaveBeenCalledWith(57.72, 12.94);
  expect(screen.getByTestId("area-row-rya")).toBeOnTheScreen();
  expect(screen.getByText("Populärast")).toBeOnTheScreen();
  expect(screen.queryByText("Närmast")).not.toBeOnTheScreen();
});

it("counts one view when the position's list replaces the popular one", async () => {
  mockLocation = { data: { latitude: 57.721, longitude: 12.94, isFallback: true }, isPending: false };
  mockGetAreas.mockResolvedValue(AREAS.map((a) => ({ ...a, distanceKm: null })));
  const rendered = await renderWithProviders(<AreaListScreen />);
  await screen.findByTestId("area-row-rya");

  mockLocation = { data: { latitude: 57.721, longitude: 12.94, isFallback: false }, isPending: false };
  mockGetAreas.mockResolvedValue(AREAS.slice(0, 2));
  await rendered.rerender(<AreaListScreen />);
  expect(await screen.findByText("Närmast")).toBeOnTheScreen();

  const views = mockTrack.mock.calls.filter(([event]) => event === "area.list_viewed");
  expect(views).toEqual([["area.list_viewed", { sort: "popularity", count: 3 }]]);
});

it("opens a destination in its own stack", async () => {
  await show();

  await user.press(screen.getByRole("button", { name: "Almenäs 4,8 km Borås Bad" }));

  expect(mockNavigate).toHaveBeenCalledWith({
    pathname: "/(tabs)/trails/area/[identifier]",
    params: { identifier: "almenas" },
  });
});
