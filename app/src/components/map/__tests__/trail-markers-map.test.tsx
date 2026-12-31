// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { getFacilityMarkers, getTrailMarkers } from "@/api/map-markers";
import { snackbarAtom } from "@/atoms/snackbar-atoms";
import { CONTRIBUTION_MARKER_COLORS, MARKER_COLORS, SWIMMING_MARKER_COLORS } from "@/components/map/marker-styles";
import TrailMarkersMap from "@/components/map/trail-markers-map";
import { FacilityType, MapMarkerFilter } from "@/data/types";
import { defined } from "@/test/defined";
import { settle } from "@/test/flush";
import { cameraHandles, mapSource, resetMapHandles, sourceHandle } from "@/test/maplibre";
import { renderWithProviders } from "@/test/render";
import type { CameraRef } from "@maplibre/maplibre-react-native";
import { notifyManager, onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { createRef } from "react";

const mockGetTrailMarkers = jest.mocked(getTrailMarkers);
const mockGetFacilityMarkers = jest.mocked(getFacilityMarkers);
const mockUseUserLocation = jest.fn();

jest.mock("@/api/map-markers");

jest.mock("@/hooks/location/useUserLocation", () => ({
  useUserLocation: () => mockUseUserLocation(),
}));

const onClusterOpen = jest.fn();
const onDismiss = jest.fn();

const ALL_OFF: MapMarkerFilter = {
  trails: false,
  contributions: false,
  swimming: false,
  shelters: false,
  firePits: false,
  accessibility: false,
};

function trailMarker(identifier: string, isAccessible = true) {
  return { identifier, name: `Led ${identifier}`, isAccessible, startLatitude: 57.72, startLongitude: 12.94 };
}

function facilityMarker(name: string, facilityType: number, isAccessible = true) {
  return { identifier: `f-${name}`, name, facilityType, isAccessible, latitude: 57.72, longitude: 12.94 };
}

// A press on a clustered source carries the cluster's counters; a single marker arrives without them.
function clusterFeature(pointCount: number, clusterId = 7) {
  return {
    nativeEvent: {
      features: [
        {
          type: "Feature",
          geometry: { type: "Point", coordinates: [12.94, 57.72] },
          properties: { point_count: pointCount, cluster_id: clusterId },
        },
      ],
    },
    stopPropagation: () => {},
  };
}

function pointFeature(properties: Record<string, unknown>) {
  return {
    nativeEvent: {
      features: [
        {
          type: "Feature",
          geometry: { type: "Point", coordinates: [12.94, 57.72] },
          properties,
        },
      ],
    },
    stopPropagation: () => {},
  };
}

async function show(filter: Partial<MapMarkerFilter> = {}, props: Record<string, unknown> = {}) {
  const cameraRef = createRef<CameraRef>();
  const rendered = await renderWithProviders(
    <TrailMarkersMap
      filter={{ ...ALL_OFF, trails: true, ...filter }}
      cameraRef={cameraRef}
      onClusterOpen={onClusterOpen}
      onDismiss={onDismiss}
      {...props}
    />,
  );
  await screen.findByTestId("maplibre-Map");
  await settle();
  return rendered;
}

beforeEach(() => {
  resetMapHandles();
  mockGetTrailMarkers.mockResolvedValue([trailMarker("t1"), trailMarker("t2", false)]);
  mockGetFacilityMarkers.mockResolvedValue([
    facilityMarker("Grillplatsen", FacilityType.FirePit),
    facilityMarker("Vindskyddet", FacilityType.Shelter, false),
    facilityMarker("Badplatsen", FacilityType.SwimmingArea, false),
  ]);
  mockUseUserLocation.mockReturnValue({ data: { isFallback: true } });
});

describe("tracking the user", () => {
  const { useCurrentPosition } = jest.requireMock("@maplibre/maplibre-react-native");

  beforeEach(() => {
    mockUseUserLocation.mockReturnValue({ data: { isFallback: false, latitude: 57.7, longitude: 12.9 } });
  });

  it("shows the puck and listens for a fix by default", async () => {
    await show();

    expect(screen.getByTestId("maplibre-UserLocation")).toBeOnTheScreen();
    expect(useCurrentPosition).toHaveBeenLastCalledWith({ enabled: true });
    expect(screen.getByText("Hittar din position…")).toBeOnTheScreen();
  });

  it("puts the locating pill where the screen has room for it, as tall as the filter button", async () => {
    await show({}, { locatingTop: 57 });

    expect(screen.getByTestId("locating-pill")).toHaveStyle({ position: "absolute", top: 57, minHeight: 40 });
  });

  it("drops the puck, the listener and the locating pill when told not to track", async () => {
    await show({}, { tracksUser: false });

    expect(screen.queryByTestId("maplibre-UserLocation")).not.toBeOnTheScreen();
    expect(useCurrentPosition).toHaveBeenLastCalledWith({ enabled: false });
    expect(screen.queryByText("Hittar din position…")).not.toBeOnTheScreen();
  });
});

it("mounts a source only for the kinds the filter asks for", async () => {
  const { unmount } = await show({ trails: true, firePits: false, shelters: false });
  expect(mapSource("trails")).toBeTruthy();
  expect(mapSource("firepits")).toBeFalsy();
  expect(mapSource("shelters")).toBeFalsy();
  expect(mapSource("swimming")).toBeFalsy();
  await unmount();

  await show({ trails: false, firePits: true, shelters: true, swimming: true });
  expect(mapSource("trails")).toBeFalsy();
  expect(mapSource("firepits")).toBeTruthy();
  expect(mapSource("shelters")).toBeTruthy();
  expect(mapSource("swimming")).toBeTruthy();
});

it("puts swimming spots in their own source, in the swimming colour", async () => {
  await show({ swimming: true });
  await waitFor(() => expect(mapSource("swimming")?.props.data.features.length).toBeTruthy());
  const layer = (id: string) => screen.queryAllByTestId("maplibre-Layer").find((node) => node.props.id === id);

  expect(
    mapSource("swimming")?.props.data.features.map((f: { properties: { name: string } }) => f.properties.name),
  ).toEqual(["Badplatsen"]);
  expect(layer("swimming-points")?.props.paint["circle-color"]).toBe(SWIMMING_MARKER_COLORS.fill);
});

it("loads the facility markers when only swimming spots are asked for", async () => {
  await show({ swimming: true });
  await waitFor(() => expect(mapSource("swimming")?.props.data.features.length).toBeTruthy());

  expect(mockGetFacilityMarkers).toHaveBeenCalled();
});

// keep-comment: one marker list feeds both sources, so a trail and a user walk must never cluster together
it("puts curated trails and user walks in separate sources", async () => {
  mockGetTrailMarkers.mockResolvedValue([trailMarker("t1"), { ...trailMarker("u1"), isContribution: true }]);
  const identifiers = (id: string) =>
    (mapSource(id)?.props.data.features ?? []).map(
      (f: { properties: { identifier: string } }) => f.properties.identifier,
    );

  const first = await show({ trails: true, contributions: true });
  await waitFor(() => expect(mapSource("contributions")?.props.data.features.length).toBeTruthy());
  expect(identifiers("trails")).toEqual(["t1"]);
  expect(identifiers("contributions")).toEqual(["u1"]);
  await first.unmount();

  const second = await show({ trails: false, contributions: true });
  await waitFor(() => expect(mapSource("contributions")?.props.data.features.length).toBeTruthy());
  expect(mapSource("trails")).toBeFalsy();
  expect(identifiers("contributions")).toEqual(["u1"]);
  await second.unmount();

  await show({ trails: true, contributions: false });
  expect(mapSource("contributions")).toBeFalsy();
});

it("draws user-walk clusters in their own colour", async () => {
  await show({ trails: true, contributions: true });
  const layer = (id: string) => screen.queryAllByTestId("maplibre-Layer").find((node) => node.props.id === id);

  expect(layer("trails-clusters")?.props.paint["circle-color"]).toBe(MARKER_COLORS.trails.fill);
  expect(layer("contributions-clusters")?.props.paint["circle-color"]).toBe(CONTRIBUTION_MARKER_COLORS.fill);
  expect(layer("contributions-points")?.props.paint["circle-color"]).toBe(CONTRIBUTION_MARKER_COLORS.fill);
});

it("never drops a cluster count when clusters from two sources overlap", async () => {
  await show({ trails: true, contributions: true, firePits: true, shelters: true, swimming: true });
  const counts = screen.queryAllByTestId("maplibre-Layer").filter((node) => node.props.id.endsWith("-cluster-count"));

  expect(counts).toHaveLength(5);
  for (const count of counts) {
    expect(count.props.layout).toMatchObject({ "text-allow-overlap": true, "text-ignore-placement": true });
  }
});

it("opens a user-walk cluster from its own source", async () => {
  await show({ trails: true, contributions: true });
  sourceHandle("contributions").getClusterExpansionZoom.mockResolvedValue(12);
  sourceHandle("contributions").getClusterLeaves.mockResolvedValue([
    { properties: { identifier: "u1" } },
    { properties: { identifier: "u2" } },
  ]);
  const contributions = mapSource("contributions");
  if (!contributions) throw new Error("expected the contributions source");

  await fireEvent(contributions, "press", clusterFeature(2));
  await waitFor(() => expect(onClusterOpen).toHaveBeenCalled());

  expect(onClusterOpen).toHaveBeenCalledWith(["u1", "u2"], { coordinate: [12.94, 57.72], radius: 16 }, 12);
  expect(sourceHandle("trails").getClusterLeaves).not.toHaveBeenCalled();
});

it("drops what is not accessible from every source when that filter is on", async () => {
  const { unmount } = await show({ trails: true, firePits: true, shelters: true, swimming: true });
  // keep-comment: both marker fetches have to land before the sources hold anything
  await waitFor(() => expect(mapSource("trails")?.props.data.features.length).toBeTruthy());
  expect(mapSource("trails")?.props.data.features).toHaveLength(2);
  expect(mapSource("shelters")?.props.data.features).toHaveLength(1);
  expect(mapSource("swimming")?.props.data.features).toHaveLength(1);
  await unmount();

  await show({ trails: true, firePits: true, shelters: true, swimming: true, accessibility: true });
  await waitFor(() => expect(mapSource("trails")?.props.data.features.length).toBeTruthy());
  expect(mapSource("trails")?.props.data.features).toHaveLength(1);
  expect(mapSource("firepits")?.props.data.features).toHaveLength(1);
  expect(mapSource("shelters")?.props.data.features).toHaveLength(0);
  expect(mapSource("swimming")?.props.data.features).toHaveLength(0);
});

// A small cluster will not separate usefully, so it opens the carousel; a big one zooms in.
it("opens a small cluster as a carousel and zooms a large one", async () => {
  await show();
  sourceHandle("trails").getClusterExpansionZoom.mockResolvedValue(12);
  sourceHandle("trails").getClusterLeaves.mockResolvedValue([
    { properties: { identifier: "t1" } },
    { properties: { identifier: "t2" } },
  ]);

  await fireEvent(defined(mapSource("trails"), "the trails source"), "press", clusterFeature(3));
  await waitFor(() => expect(onClusterOpen).toHaveBeenCalled());

  expect(onClusterOpen).toHaveBeenCalledWith(["t1", "t2"], { coordinate: [12.94, 57.72], radius: 16 }, 12);

  onClusterOpen.mockClear();
  await fireEvent(defined(mapSource("trails"), "the trails source"), "press", clusterFeature(40));
  await waitFor(() =>
    expect(defined(cameraHandles().at(-1), "a camera").flyTo).toHaveBeenCalledWith(
      expect.objectContaining({ center: [12.94, 57.72], zoom: 12 }),
    ),
  );

  expect(onClusterOpen).not.toHaveBeenCalled();
});

it("closes the open selection when a single facility is named", async () => {
  await show({ firePits: true });

  await fireEvent(
    defined(mapSource("firepits"), "the firepits source"),
    "press",
    pointFeature({ name: "Grillplatsen", isAccessible: true }),
  );

  expect(await screen.findByText("Grillplatsen")).toBeOnTheScreen();
  expect(onDismiss).toHaveBeenCalledTimes(1);
});

it("closes the open selection when a trail or facility cluster is zoomed instead", async () => {
  await show({ firePits: true });
  sourceHandle("trails").getClusterExpansionZoom.mockResolvedValue(12);
  sourceHandle("firepits").getClusterExpansionZoom.mockResolvedValue(14);

  await fireEvent(defined(mapSource("trails"), "the trails source"), "press", clusterFeature(40));
  await waitFor(() => expect(onDismiss).toHaveBeenCalledTimes(1));

  await fireEvent(defined(mapSource("firepits"), "the firepits source"), "press", clusterFeature(4));
  await waitFor(() => expect(onDismiss).toHaveBeenCalledTimes(2));
});

it("keeps the selection to the carousel it opens when a cluster opens one", async () => {
  await show();
  sourceHandle("trails").getClusterExpansionZoom.mockResolvedValue(12);
  sourceHandle("trails").getClusterLeaves.mockResolvedValue([{ properties: { identifier: "t1" } }]);

  await fireEvent(defined(mapSource("trails"), "the trails source"), "press", clusterFeature(3));
  await waitFor(() => expect(onClusterOpen).toHaveBeenCalled());

  expect(onDismiss).not.toHaveBeenCalled();
});

// A cluster that cannot break apart further opens whatever its size, or the trails inside are unreachable.
it("opens a large cluster that cannot be zoomed apart", async () => {
  await show();
  // Past clusterMaxZoom: zooming would not separate these.
  sourceHandle("trails").getClusterExpansionZoom.mockResolvedValue(18);
  sourceHandle("trails").getClusterLeaves.mockResolvedValue([{ properties: { identifier: "t1" } }]);

  await fireEvent(defined(mapSource("trails"), "the trails source"), "press", clusterFeature(40));
  await waitFor(() => expect(onClusterOpen).toHaveBeenCalled());

  expect(onClusterOpen).toHaveBeenCalledWith(["t1"], { coordinate: [12.94, 57.72], radius: 20 }, 18);
});

it("opens a single trail straight into its own carousel", async () => {
  await show();

  await fireEvent(defined(mapSource("trails"), "the trails source"), "press", pointFeature({ identifier: "t1" }));
  await waitFor(() => expect(onClusterOpen).toHaveBeenCalled());

  expect(onClusterOpen).toHaveBeenCalledWith(["t1"], { coordinate: [12.94, 57.72], radius: 9 });
});

// Facilities have no detail screen: a cluster zooms, and a single pin names itself.
it("zooms a facility cluster and names a single facility", async () => {
  await show({ firePits: true });
  sourceHandle("firepits").getClusterExpansionZoom.mockResolvedValue(14);

  await fireEvent(defined(mapSource("firepits"), "the firepits source"), "press", clusterFeature(4));
  await waitFor(() =>
    expect(defined(cameraHandles().at(-1), "a camera").flyTo).toHaveBeenCalledWith(
      expect.objectContaining({ zoom: 14 }),
    ),
  );
  expect(onClusterOpen).not.toHaveBeenCalled();

  await fireEvent(
    defined(mapSource("firepits"), "the firepits source"),
    "press",
    pointFeature({ name: "Grillplatsen", isAccessible: true }),
  );
  expect(await screen.findByText("Grillplatsen")).toBeOnTheScreen();
});

// The bubble hangs over the pin, so it goes when the pin does.
it("takes the name bubble down with the pin it belongs to", async () => {
  const { rerender } = await show({ firePits: true });

  await fireEvent(
    defined(mapSource("firepits"), "the firepits source"),
    "press",
    pointFeature({ name: "Grillplatsen", isAccessible: true }),
  );
  expect(await screen.findByText("Grillplatsen")).toBeOnTheScreen();

  await rerender(
    <TrailMarkersMap
      filter={{ ...ALL_OFF, trails: true, firePits: false }}
      cameraRef={createRef<CameraRef>()}
      onClusterOpen={onClusterOpen}
      onDismiss={onDismiss}
    />,
  );

  expect(screen.queryByText("Grillplatsen")).not.toBeOnTheScreen();
});

it("keeps the bubble of a place that is two kinds while one of its pins is still shown", async () => {
  const both = FacilityType.SwimmingArea | FacilityType.Shelter;
  const props = { cameraRef: createRef<CameraRef>(), onClusterOpen, onDismiss };
  const { rerender } = await show({ swimming: true, shelters: true });
  const swimming = mapSource("swimming");
  if (!swimming) throw new Error("expected the swimming source");

  await fireEvent(swimming, "press", pointFeature({ name: "Badet", isAccessible: true, facilityType: both }));
  expect(await screen.findByText("Badet")).toBeOnTheScreen();

  await rerender(<TrailMarkersMap filter={{ ...ALL_OFF, swimming: false, shelters: true }} {...props} />);
  expect(screen.getByText("Badet")).toBeOnTheScreen();

  await rerender(<TrailMarkersMap filter={{ ...ALL_OFF, swimming: false, shelters: false }} {...props} />);
  expect(screen.queryByText("Badet")).not.toBeOnTheScreen();
});

it("clears the bubble when the map itself is pressed", async () => {
  await show({ firePits: true });

  await fireEvent(
    defined(mapSource("firepits"), "the firepits source"),
    "press",
    pointFeature({ name: "Grillplatsen", isAccessible: true }),
  );
  await screen.findByText("Grillplatsen");
  await fireEvent(screen.getByTestId("maplibre-Map"), "press");

  expect(screen.queryByText("Grillplatsen")).not.toBeOnTheScreen();
  expect(onDismiss).toHaveBeenCalled();
});

// A failed marker fetch keeps the map as it is; the failure goes to the snackbar.
it("reports a failed fetch without taking the map down", async () => {
  mockGetTrailMarkers.mockRejectedValue(new Error("500"));
  const { store } = await show();

  await waitFor(() => expect(store.get(snackbarAtom).visible).toBeTruthy());

  expect(store.get(snackbarAtom)).toMatchObject({ type: "error" });
  expect(screen.getByTestId("maplibre-Map")).toBeOnTheScreen();
});

// Offline the map screen says so itself; a snackbar on top would repeat it.
it("keeps a failed fetch quiet while offline", async () => {
  onlineManager.setOnline(false);
  mockGetTrailMarkers.mockRejectedValue(new TypeError("Network request failed"));
  const { store } = await show();
  await settle();

  expect(mockGetTrailMarkers).toHaveBeenCalled();
  expect(store.get(snackbarAtom).visible).toBe(false);
});

// A failed refetch keeps the markers already shown, so the query stays errored through the
// reconnect's own refetch; a subscribed online flag would replay the failure right then.
it("does not replay the offline failure when the connection comes back", async () => {
  // Synchronous, so the offline failure reaches the screen before the reconnect does. keep-comment: react-query notifies on a timer
  notifyManager.setScheduler((callback) => callback());
  try {
    mockGetTrailMarkers.mockResolvedValueOnce([]);
    const { store, queryClient } = await show();

    await act(async () => onlineManager.setOnline(false));
    mockGetTrailMarkers.mockRejectedValueOnce(new TypeError("Network request failed"));
    await act(async () => queryClient.refetchQueries({ queryKey: ["trails", "markers"] }));
    await settle();

    mockGetTrailMarkers.mockReturnValueOnce(new Promise(() => {}));
    await act(async () => onlineManager.setOnline(true));
    await settle();

    expect(mockGetTrailMarkers).toHaveBeenCalledTimes(3);
    expect(store.get(snackbarAtom).visible).toBe(false);
  } finally {
    notifyManager.setScheduler((callback) => setTimeout(callback, 0));
    onlineManager.setOnline(true);
  }
});

// The ring is the tapped marker's own radius plus a fixed gap, for a single point and a cluster alike.
it("rings the highlighted marker just outside its own edge", async () => {
  await show({}, { highlight: { coordinate: [12.94, 57.72], radius: 26 } });

  const ring = screen.queryAllByTestId("maplibre-GeoJSONSource").find((node) => node.props.id === "trail-highlight");
  expect(ring?.props.data.features[0].properties).toEqual({ radius: 31 });
});
