// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { deferred } from "@/test/deferred";
import { trailCard } from "@/test/fixtures/trail";
import { getTrailCards } from "@/api/trails";
import { getAreaByIdentifier } from "@/api/areas";
import AreaMapScreen from "@/components/area/area-map-screen";
import { HOME_AREA_ROUTES } from "@/components/area/area-routes";
import { MAP_FADE_MS } from "@/components/map/map";
import { CityArea, FacilityType } from "@/data/types";
import { defined } from "@/test/defined";
import { cameraHandles, mapSource, sourceHandle } from "@/test/maplibre";
import { renderWithProviders } from "@/test/render";
import { act, fireEvent, screen, userEvent, waitFor } from "@testing-library/react-native";
import { Animated } from "react-native";

const user = userEvent.setup();

const maplibre = jest.requireMock("@maplibre/maplibre-react-native");
const mockGetArea = jest.mocked(getAreaByIdentifier);
const mockBack = jest.fn();
const mockUseLiveUserLocation = jest.fn();

jest.mock("@/api/areas");

const mockNavigate = jest.fn();
const mockGetTrailCards = jest.mocked(getTrailCards);

jest.mock("@/api/trails");

let mockParams: { identifier: string; focus?: string } = { identifier: "kypesjon" };

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ back: mockBack, navigate: mockNavigate }),
}));

jest.mock("@/hooks/location/useLiveUserLocation", () => ({
  useLiveUserLocation: () => mockUseLiveUserLocation(),
}));

const TRAIL: CityArea["trails"][number] = {
  identifier: "t",
  name: "Runt sjön",
  trailLength: 3,
  classification: 1,
  averageRating: 0,
  path: [
    [12.95, 57.72],
    [12.97, 57.74],
  ],
};

const FACILITY: CityArea["facilities"][number] = {
  identifier: "bad",
  name: "",
  facilityType: FacilityType.SwimmingArea,
  isAccessible: false,
  latitude: 57.71,
  longitude: 12.93,
};

const AREA: CityArea = {
  identifier: "kypesjon",
  name: "Kypesjön",
  location: "",
  boundary: [
    [
      [
        [12.9, 57.7],
        [13.0, 57.7],
        [13.0, 57.8],
        [12.9, 57.7],
      ],
    ],
  ],
  trails: [TRAIL],
  facilities: [FACILITY],
};

async function show(area: CityArea = AREA) {
  mockGetArea.mockResolvedValue(area);
  await renderWithProviders(<AreaMapScreen routes={HOME_AREA_ROUTES} />);
  await screen.findByText(area.name);
}

function press(features: { identifier?: string; name?: string; coordinates?: [number, number] }[]) {
  return {
    nativeEvent: {
      features: features.map(({ coordinates = [12.95, 57.72], ...properties }) => ({
        type: "Feature",
        geometry: { type: "Point", coordinates },
        properties,
      })),
    },
    stopPropagation: () => {},
  };
}

function card(identifier: string, name: string) {
  return trailCard({ identifier, name, trailLength: 3 });
}

beforeEach(() => {
  maplibre.resetHandles();
  mockParams = { identifier: "kypesjon" };
  mockUseLiveUserLocation.mockReturnValue(null);
  mockGetTrailCards.mockResolvedValue([card("t", "Runt sjön"), card("u", "Kortslingan")]);
});

it("marks each trail at its start, as on the map tab", async () => {
  await show();

  const trails = mapSource("area-trails")?.props.data.features;
  expect(trails).toEqual([
    expect.objectContaining({
      properties: { identifier: "t", isAccessible: false },
      geometry: { type: "Point", coordinates: [12.95, 57.72] },
    }),
  ]);
  expect(
    screen
      .queryAllByTestId("maplibre-Layer")
      .some((node) => node.props.type === "line" && node.props.id.startsWith("area-trails")),
  ).toBe(false);
});

it("closes the filter when the map or a place on it is pressed", async () => {
  await show();

  await user.press(screen.getByRole("button", { name: "Filter 2" }));
  expect(screen.getByTestId("map-filter-panel")).toBeOnTheScreen();
  await act(async () => {
    screen.getByTestId("maplibre-Map").props.onPress();
  });
  expect(screen.queryByTestId("map-filter-panel")).not.toBeOnTheScreen();

  await user.press(screen.getByRole("button", { name: "Filter 2" }));
  expect(screen.getByTestId("map-filter-panel")).toBeOnTheScreen();
  await act(async () => {
    mapSource("area-swimming")?.props.onPress(press([{ name: "Kypebadet", coordinates: [12.93, 57.71] }]));
  });
  expect(screen.queryByTestId("map-filter-panel")).not.toBeOnTheScreen();
});

it("keeps the filter open while its own rows are toggled", async () => {
  await show();

  await user.press(screen.getByRole("button", { name: "Filter 2" }));
  await user.press(screen.getByRole("checkbox", { name: "Leder" }));

  expect(screen.getByTestId("map-filter-panel")).toBeOnTheScreen();
});

it("opens the trail card on a tapped trail and goes on to the trail", async () => {
  await show();

  await act(async () => {
    mapSource("area-trails")?.props.onPress(press([{ identifier: "t" }]));
  });
  await waitFor(() => expect(mockGetTrailCards).toHaveBeenCalled());
  await screen.findByText("Runt sjön");

  expect(mockGetTrailCards).toHaveBeenCalledWith(["t"]);
  expect(screen.queryByTestId("area-map-legend")).not.toBeOnTheScreen();

  await user.press(defined(screen.getAllByText("Läs mer")[0], "Läs mer"));
  expect(mockNavigate).toHaveBeenCalledWith({
    pathname: "/(tabs)/(home)/trail/[identifier]",
    params: { identifier: "t" },
  });
});

it("opens every trail that starts where the finger lands", async () => {
  await show();

  await act(async () => {
    mapSource("area-trails")?.props.onPress(press([{ identifier: "t" }, { identifier: "u" }, { identifier: "t" }]));
  });
  await screen.findByText("Kortslingan");

  expect(screen.getByText("Runt sjön")).toBeOnTheScreen();
  expect(screen.getByText("1/2")).toBeOnTheScreen();
  expect(screen.queryByText("1/3")).not.toBeOnTheScreen();
});

it("shows a tapped place's name, and a tap on the map clears it", async () => {
  await show();

  await act(async () => {
    mapSource("area-swimming")?.props.onPress(press([{ name: "Kypebadet", coordinates: [12.93, 57.71] }]));
  });

  expect(screen.getByTestId("map-name-bubble")).toHaveTextContent("Kypebadet");

  await act(async () => {
    screen.getByTestId("maplibre-Map").props.onPress();
  });

  expect(screen.queryByTestId("map-name-bubble")).not.toBeOnTheScreen();
  expect(screen.getByTestId("area-map-legend")).toBeOnTheScreen();
});

it("draws the area named in the route with its name on the back chip", async () => {
  await show();

  expect(mockGetArea).toHaveBeenCalledWith("kypesjon");
  expect(mapSource("area-boundary")?.props.data.features).toHaveLength(1);
  expect(mapSource("area-trails")?.props.data.features).toHaveLength(1);
  expect(screen.getByText("1 badplats")).toBeOnTheScreen();

  await user.press(screen.getByRole("button", { name: "Gå tillbaka" }));
  expect(mockBack).toHaveBeenCalled();
});

it("frames the area once both the map and the area are there", async () => {
  await show();

  await act(async () => {
    screen.getByTestId("maplibre-Map").props.onDidFinishLoadingMap();
  });

  expect(maplibre.handlesFor("Camera").at(-1).fitBounds).toHaveBeenCalledWith(
    [12.9, 57.7, 13.0, 57.8],
    expect.objectContaining({ duration: 0 }),
  );
});

it("opens on the area instead of jumping there once the map has loaded", async () => {
  await show();

  expect(screen.getByTestId("maplibre-Camera").props.initialViewState).toEqual(
    expect.objectContaining({ bounds: [12.9, 57.7, 13.0, 57.8] }),
  );
});

it("keeps the map covered while the area loads, so its jump to the area is not seen", async () => {
  const timing = jest.spyOn(Animated, "timing");
  const coverFades = () =>
    timing.mock.calls.filter(([, config]) => config.toValue === 0 && config.duration === MAP_FADE_MS);
  const rendered = () => fireEvent(screen.getByTestId("maplibre-Map"), "didFinishRenderingMapFully");
  const loading = deferred<CityArea>();
  mockGetArea.mockReturnValue(loading.promise);
  await renderWithProviders(<AreaMapScreen routes={HOME_AREA_ROUTES} />);
  await rendered();
  expect(coverFades()).toHaveLength(0);

  await act(async () => loading.resolve(AREA));
  await screen.findByText(AREA.name);
  await rendered();

  expect(coverFades()).toHaveLength(1);
});

it("puts the user's position above the area", async () => {
  mockUseLiveUserLocation.mockReturnValue({ position: [12.94, 57.73], heading: null });
  await show();

  const halo = screen.queryAllByTestId("maplibre-Layer").find((node) => node.props.id === "area-user-halo");
  expect(halo?.props.afterId).toBe("area-shelter-points");
});

function clusterPress(pointCount: number, coordinates: [number, number] = [12.95, 57.72]) {
  return {
    nativeEvent: {
      features: [
        {
          type: "Feature",
          geometry: { type: "Point", coordinates },
          properties: { point_count: pointCount, cluster_id: 7 },
        },
      ],
    },
    stopPropagation: () => {},
  };
}

// keep-comment: as on the map tab, a cluster of up to ten trails opens them all in the carousel, even where it could split
it("opens the trails of a small cluster together", async () => {
  await show();
  sourceHandle("area-trails").getClusterExpansionZoom.mockResolvedValue(15);
  sourceHandle("area-trails").getClusterLeaves.mockResolvedValue([
    { properties: { identifier: "t" } },
    { properties: { identifier: "u" } },
  ]);

  await act(async () => {
    await mapSource("area-trails")?.props.onPress(clusterPress(2));
  });
  await screen.findByText("Kortslingan");

  expect(sourceHandle("area-trails").getClusterLeaves).toHaveBeenCalledWith(7, 2, 0);
  expect(screen.getByText("1/2")).toBeOnTheScreen();
});

it("zooms into a large cluster that breaks apart", async () => {
  await show();
  sourceHandle("area-trails").getClusterExpansionZoom.mockResolvedValue(13);

  await act(async () => {
    await mapSource("area-trails")?.props.onPress(clusterPress(12));
  });

  expect(sourceHandle("area-trails").getClusterLeaves).not.toHaveBeenCalled();
  expect(cameraHandles().at(-1)?.flyTo).toHaveBeenCalledWith({ center: [12.95, 57.72], zoom: 13, duration: 500 });
});

it("zooms into a cluster of facilities", async () => {
  await show();
  sourceHandle("area-swimming").getClusterExpansionZoom.mockResolvedValue(14);

  await act(async () => {
    await mapSource("area-swimming")?.props.onPress(clusterPress(3, [12.93, 57.71]));
  });

  expect(cameraHandles().at(-1)?.flyTo).toHaveBeenCalledWith({ center: [12.93, 57.71], zoom: 14, duration: 500 });
});

// keep-comment: as on the map tab, fire pits a few metres apart split only past zoom 16, and a tap must still get there
it("zooms a cluster of facilities past zoom 16 until each place stands alone", async () => {
  await show();
  sourceHandle("area-firePit").getClusterExpansionZoom.mockResolvedValue(17);

  await act(async () => {
    await mapSource("area-firePit")?.props.onPress(clusterPress(3, [12.93, 57.71]));
  });

  expect(sourceHandle("area-firePit").getClusterLeaves).not.toHaveBeenCalled();
  expect(cameraHandles().at(-1)?.flyTo).toHaveBeenCalledWith({ center: [12.93, 57.71], zoom: 17, duration: 500 });
  expect(screen.queryByTestId("map-name-bubble")).not.toBeOnTheScreen();
});

// keep-comment: fire pit names are near-identical, so a tapped fire pit says what it is, never its imported name
it("calls a tapped fire pit a fire pit rather than its imported name", async () => {
  await show({
    ...AREA,
    facilities: [{ ...FACILITY, identifier: "g", name: "Rya åsar - grillplats", facilityType: FacilityType.FirePit }],
  });
  const [firePit] = mapSource("area-firePit")?.props.data.features ?? [];

  await act(async () => {
    await mapSource("area-firePit")?.props.onPress({
      nativeEvent: { features: [firePit] },
      stopPropagation: () => {},
    });
  });

  expect(screen.getByTestId("map-name-bubble")).toHaveTextContent("1 grillplats");
});

// keep-comment: a counted row's link shows which of its own kind are accessible, not every accessible place in the area
it("frames only the accessible places of the asked kind", async () => {
  mockParams = { identifier: "kypesjon", focus: "firePit" };
  await show({
    ...AREA,
    facilities: [
      { ...FACILITY, identifier: "g", facilityType: FacilityType.FirePit, isAccessible: true },
      {
        ...FACILITY,
        identifier: "v",
        facilityType: FacilityType.Shelter,
        isAccessible: true,
        latitude: 57.8,
      },
      { ...FACILITY, identifier: "g2", facilityType: FacilityType.FirePit, latitude: 57.79 },
    ],
  });

  await act(async () => {
    screen.getByTestId("maplibre-Map").props.onDidFinishLoadingMap();
  });

  const [bounds] = cameraHandles().at(-1)?.fitBounds.mock.calls.at(-1) ?? [];
  expect(bounds[0]).toBeCloseTo(12.928);
  expect(bounds[1]).toBeCloseTo(57.708);
  expect(bounds[2]).toBeCloseTo(12.932);
  expect(bounds[3]).toBeCloseTo(57.712);
});

it("says so when the area could not be loaded", async () => {
  mockGetArea.mockRejectedValue(new Error("network"));
  await renderWithProviders(<AreaMapScreen routes={HOME_AREA_ROUTES} />);
  expect(await screen.findByText("Kunde inte ladda kartdata")).toBeOnTheScreen();
});

describe("filter", () => {
  const MIXED: CityArea = {
    ...AREA,
    trails: [
      { ...TRAIL, identifier: "t", isAccessible: false },
      { ...TRAIL, identifier: "ramp", isAccessible: true },
    ],
    facilities: [
      { ...FACILITY, identifier: "bad", isAccessible: false },
      { ...FACILITY, identifier: "g", facilityType: FacilityType.FirePit, isAccessible: true },
    ],
  };
  const ids = (id: string) =>
    (mapSource(id)?.props.data.features ?? []).map(
      (feature: GeoJSON.Feature) => feature.properties?.identifier ?? feature.id,
    );

  async function toggle(label: string) {
    await user.press(screen.getByRole("button", { name: "Filter 3" }));
    await user.press(screen.getByRole("checkbox", { name: label }));
  }

  it("offers the map tab's filter with the kinds this area has on the map", async () => {
    await show(MIXED);

    await user.press(screen.getByRole("button", { name: "Filter 3" }));

    for (const key of ["trails", "swimming", "firePits", "accessibility"]) {
      expect(screen.getByTestId(`map-filter-row-${key}`)).toBeOnTheScreen();
    }
    expect(screen.queryByTestId("map-filter-row-shelters")).not.toBeOnTheScreen();
    expect(screen.queryByTestId("map-filter-row-contributions")).not.toBeOnTheScreen();
  });

  // keep-comment: swimming spots have no coordinates yet, so their row must not offer a kind with nothing to show
  it("leaves out a kind with nothing on the map, and accessibility when nothing is accessible", async () => {
    await show({
      ...AREA,
      facilities: [
        { ...FACILITY, latitude: undefined, longitude: undefined },
        { ...FACILITY, identifier: "v", facilityType: FacilityType.Shelter },
      ],
    });

    await user.press(screen.getByRole("button", { name: "Filter 2" }));

    expect(screen.getByTestId("map-filter-row-trails")).toBeOnTheScreen();
    expect(screen.getByTestId("map-filter-row-shelters")).toBeOnTheScreen();
    expect(screen.queryByTestId("map-filter-row-swimming")).not.toBeOnTheScreen();
    expect(screen.queryByTestId("map-filter-row-firePits")).not.toBeOnTheScreen();
    expect(screen.queryByTestId("map-filter-row-accessibility")).not.toBeOnTheScreen();
  });

  it("hides a kind that is turned off", async () => {
    await show(MIXED);

    await toggle("Badplatser");

    expect(ids("area-swimming")).toEqual([]);
    expect(ids("area-firePit")).toEqual(["g"]);
    expect(ids("area-trails")).toEqual(["t", "ramp"]);
  });

  it("keeps only the accessible places when accessibility is on", async () => {
    await show(MIXED);

    await toggle("Tillgänglighet");

    expect(ids("area-trails")).toEqual(["ramp"]);
    expect(ids("area-swimming")).toEqual([]);
    expect(ids("area-firePit")).toEqual(["g"]);
  });

  // keep-comment: a counted row's "show on the map" must show which ones are accessible, now that no ring marks them
  it("opens on only the accessible places from a counted row", async () => {
    mockParams = { identifier: "kypesjon", focus: "firePit" };
    await show(MIXED);

    expect(ids("area-trails")).toEqual(["ramp"]);
    expect(ids("area-swimming")).toEqual([]);
  });

  // keep-comment: a link can arrive after the data changed; the accessibility row must stay so the empty map can be undone
  it("keeps the accessibility row while it is on, even when nothing is accessible", async () => {
    mockParams = { identifier: "kypesjon", focus: "firePit" };
    await show(AREA);

    await toggle("Tillgänglighet");

    expect(ids("area-trails")).toEqual(["t"]);
    expect(screen.queryByTestId("map-filter-row-accessibility")).not.toBeOnTheScreen();
  });
});
