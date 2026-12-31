// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import MapScreen from "@/app/(tabs)/(map)/index";
import { SCREEN_PADDING, SCREEN_TOP_GAP } from "@/constants/constants";
import { AppDarkTheme, AppDefaultTheme } from "@/constants/theme";
import { MapMarkerFilter } from "@/data/types";
import { UserLocation } from "@/hooks/location/useUserLocation";
import { settle } from "@/test/flush";
import { renderWithProviders } from "@/test/render";
import { onlineManager } from "@tanstack/react-query";
import { act, screen, userEvent } from "@testing-library/react-native";

const user = userEvent.setup();

const mockNavigate = jest.fn();
const mockFlyTo = jest.fn();

let mockLocation: UserLocation | null = null;

let mockNow: number;

type Listeners = Record<string, Set<() => void>>;

function emitter() {
  const listeners: Listeners = {};
  return {
    listeners,
    addListener: (event: string, listener: () => void) => {
      (listeners[event] ??= new Set()).add(listener);
      return () => listeners[event]?.delete(listener);
    },
  };
}

const mockTab = emitter();
const mockScreen = { ...emitter(), getParent: () => mockTab };

jest.mock("expo-router", () => ({
  useRouter: () => ({ navigate: (...args: unknown[]) => mockNavigate(...args) }),
  useNavigation: () => mockScreen,
}));

function emit(target: { listeners: Listeners }, event: string) {
  target.listeners[event]?.forEach((listener) => listener());
}

jest.mock("@/hooks/location/useUserLocation", () => ({
  useUserLocation: () => ({ data: mockLocation }),
}));

interface MarkersMapProps {
  filter: MapMarkerFilter;
  cameraRef: { current: unknown };
  highlight: { coordinate: [number, number]; radius: number } | null;
  initialViewState?: { center: [number, number]; zoom: number; bearing?: number; pitch?: number };
  attributionPosition?: { bottom: number; left: number };
  locatingTop?: number;
  onRegionDidChange: (event: unknown) => void;
  onClusterOpen: (
    identifiers: string[],
    highlight: { coordinate: [number, number]; radius: number },
    expansionZoom?: number,
  ) => void;
  onDismiss: () => void;
  onMapReady: () => void;
  tracksUser?: boolean;
}

// The map has its own suite; this stub covers the wiring — what the screen hands it, and what comes back.
const mockMap: { props: MarkersMapProps | null } = { props: null };

jest.mock("@/components/map/trail-markers-map", () => {
  const ReactActual = jest.requireActual("react");
  const { View } = jest.requireActual("react-native");
  return {
    __esModule: true,
    default: (props: MarkersMapProps) => {
      mockMap.props = props;
      // The screen only ever calls flyTo on the camera handle.
      props.cameraRef.current = { flyTo: (...args: unknown[]) => mockFlyTo(...args) };
      return ReactActual.createElement(View, { testID: "trail-markers-map" });
    },
  };
});

interface CarouselProps {
  identifiers: string[];
  onMeasure: (height: number) => void;
  onClose: () => void;
  onReadMore: (identifier: string) => void;
  onShowOnMap: (identifier: string) => void;
}

const mockCarousel: { props: CarouselProps | null } = { props: null };

jest.mock("@/components/map/trail-card-carousel", () => {
  const ReactActual = jest.requireActual("react");
  const { View } = jest.requireActual("react-native");
  return {
    __esModule: true,
    default: (props: CarouselProps) => {
      mockCarousel.props = props;
      return ReactActual.createElement(View, { testID: "trail-card-carousel" });
    },
  };
});

const HERE: UserLocation = { latitude: 57.5, longitude: 12.5, isFallback: false };
const BORAS_FALLBACK: UserLocation = { latitude: 57.721, longitude: 12.94, isFallback: true };
const TAP = { coordinate: [12.5, 57.5] as [number, number], radius: 26 };

type AppTheme = typeof AppDefaultTheme | typeof AppDarkTheme;

beforeEach(() => {
  mockMap.props = null;
  mockCarousel.props = null;
  mockLocation = HERE;
  // Past every debounce window the previous test may have opened.
  mockNow = 1_700_000_000_000;
  jest.spyOn(Date, "now").mockImplementation(() => mockNow);
});

async function show(theme: AppTheme = AppDefaultTheme) {
  const rendered = await renderWithProviders(<MapScreen />, { theme });
  await settle();
  return rendered;
}

function map() {
  if (!mockMap.props) throw new Error("The map is not mounted");
  return mockMap.props;
}

// The map renders only once it reports ready, so every test past the cover says so first.
async function mapReady() {
  await act(async () => {
    map().onMapReady();
  });
}

async function blur() {
  await act(async () => {
    emit(mockTab, "blur");
  });
}

async function refocus() {
  await act(async () => {
    emit(mockTab, "focus");
  });
}

async function pan(zoom: number, { userInteraction = true, center = [12.5, 57.5], bearing = 0, pitch = 0 } = {}) {
  await act(async () => {
    map().onRegionDidChange({ nativeEvent: { center, zoom, bearing, pitch, userInteraction } });
  });
}

async function openCluster(identifiers: string[], expansionZoom?: number) {
  await act(async () => {
    map().onClusterOpen(identifiers, TAP, expansionZoom);
  });
}

async function toggleFilter(label: string) {
  await user.press(screen.getByRole("button", { name: "Filter 2" }));
  await user.press(screen.getByRole("checkbox", { name: label }));
}

describe("MapScreen — the map and its cover", () => {
  it("mounts the map on the focused tab", async () => {
    await show();

    expect(screen.getByTestId("trail-markers-map")).toBeOnTheScreen();
  });

  it("fills the screen", async () => {
    await show();

    expect(screen.getByTestId("map-screen")).toHaveStyle({ flex: 1 });
  });

  it("shades the map behind the status bar, without taking its touches", async () => {
    await show();

    expect(screen.getByTestId("map-status-bar-shade")).toHaveStyle({ position: "absolute", top: 0, height: 47 + 20 });
    expect(screen.getByTestId("map-status-bar-shade")).toHaveProp("pointerEvents", "none");
  });

  it("keeps the locating message below the status bar", async () => {
    await show();

    expect(map().locatingTop).toBe(47 + SCREEN_TOP_GAP);
  });

  it("floats the filter menu in the top-right corner, below the status bar", async () => {
    await show();

    expect(screen.getByTestId("map-top-bar")).toHaveStyle({
      position: "absolute",
      top: 47 + SCREEN_TOP_GAP,
      right: SCREEN_PADDING,
    });
    expect(screen.getByTestId("map-filter-trigger")).toBeOnTheScreen();
  });

  // The cover hides the map's first blank frames.
  it("covers the map until it reports itself ready", async () => {
    await show();

    expect(screen.getByTestId("map-cover")).toBeOnTheScreen();

    await mapReady();

    expect(screen.queryByTestId("map-cover")).not.toBeOnTheScreen();
  });

  it("paints the cover in the theme background", async () => {
    await show();

    expect(screen.getByTestId("map-cover")).toHaveStyle({
      position: "absolute",
      backgroundColor: AppDefaultTheme.colors.background,
    });
  });

  it("paints the cover dark in dark mode", async () => {
    await show(AppDarkTheme);

    expect(screen.getByTestId("map-cover")).toHaveStyle({ backgroundColor: AppDarkTheme.colors.background });
  });
});

describe("MapScreen — the filter menu", () => {
  async function openFilter() {
    await user.press(screen.getByRole("button", { name: "Filter 2" }));
    expect(screen.getByTestId("map-filter-panel")).toBeOnTheScreen();
  }

  it("closes when the map is pressed", async () => {
    await show();
    await mapReady();
    await openFilter();

    await act(async () => {
      map().onDismiss();
    });

    expect(screen.queryByTestId("map-filter-panel")).not.toBeOnTheScreen();
  });

  it("closes when a marker opens its cards", async () => {
    await show();
    await mapReady();
    await openFilter();

    await openCluster(["t1"]);

    expect(screen.queryByTestId("map-filter-panel")).not.toBeOnTheScreen();
  });

  it("stays open while its own rows are toggled", async () => {
    await show();
    await mapReady();
    await openFilter();

    await user.press(screen.getByRole("checkbox", { name: "Vindskydd" }));

    expect(screen.getByTestId("map-filter-panel")).toBeOnTheScreen();
  });
});

describe("MapScreen — offline", () => {
  it("shows the map as usual while online", async () => {
    await show();

    expect(screen.queryByTestId("map-offline-screen")).not.toBeOnTheScreen();
  });

  // The style never loads offline, so the screen says so the way every other tab does.
  it("fills the unloaded map with the offline screen", async () => {
    onlineManager.setOnline(false);
    await show();

    expect(screen.getByTestId("map-offline-screen")).toHaveStyle({ position: "absolute" });
    expect(screen.getByText("Ingen anslutning")).toBeOnTheScreen();
    expect(screen.getByText("Innehållet laddas när du är online igen.")).toBeOnTheScreen();
  });

  it("drops the filter and the locate button, which have no map to act on", async () => {
    onlineManager.setOnline(false);
    await show();

    expect(screen.queryByTestId("map-top-bar")).not.toBeOnTheScreen();
    expect(screen.queryByTestId("map-filter-trigger")).not.toBeOnTheScreen();
    expect(screen.queryByTestId("center-on-user")).not.toBeOnTheScreen();
  });

  it("gives the map back once the connection returns", async () => {
    onlineManager.setOnline(false);
    await show();

    await act(async () => onlineManager.setOnline(true));

    expect(screen.queryByTestId("map-offline-screen")).not.toBeOnTheScreen();
    expect(screen.getByTestId("map-filter-trigger")).toBeOnTheScreen();
  });

  // A map that already loaded keeps working from its cache; the app banner says it is offline.
  it("leaves a loaded map usable when the connection drops", async () => {
    await show();
    await mapReady();

    await act(async () => onlineManager.setOnline(false));

    expect(screen.queryByTestId("map-offline-screen")).not.toBeOnTheScreen();
    expect(screen.getByTestId("map-filter-trigger")).toBeOnTheScreen();
    expect(screen.getByTestId("center-on-user")).toBeOnTheScreen();
  });
});

describe("MapScreen — leaving and returning to the tab", () => {
  it("unmounts the map when the tab is left", async () => {
    await show();
    await mapReady();

    await blur();

    expect(screen.queryByTestId("trail-markers-map")).not.toBeOnTheScreen();
  });

  it("keeps the map while a screen is pushed over it in the same tab", async () => {
    await show();
    await mapReady();

    await act(async () => {
      emit(mockScreen, "blur");
    });

    expect(screen.getByTestId("trail-markers-map")).toBeOnTheScreen();
    expect(screen.queryByTestId("map-cover")).not.toBeOnTheScreen();
  });

  it("stops tracking the user under a pushed screen, and resumes on return", async () => {
    await show();
    await mapReady();
    expect(map().tracksUser).toBe(true);

    await act(async () => {
      emit(mockScreen, "blur");
    });
    expect(map().tracksUser).toBe(false);

    await act(async () => {
      emit(mockScreen, "focus");
    });
    expect(map().tracksUser).toBe(true);
  });

  it("stops listening to the tab once the screen is gone", async () => {
    const rendered = await show();

    await rendered.unmount();

    expect(mockTab.listeners.focus?.size ?? 0).toBe(0);
    expect(mockTab.listeners.blur?.size ?? 0).toBe(0);
    expect(mockScreen.listeners.focus?.size ?? 0).toBe(0);
    expect(mockScreen.listeners.blur?.size ?? 0).toBe(0);
  });

  it("covers the empty space left behind", async () => {
    await show();
    await mapReady();

    await blur();

    expect(screen.getByTestId("map-cover")).toBeOnTheScreen();
  });

  // The screen stays mounted across the map's blur, which is how it remembers the camera.
  it("keeps the screen's own chrome up while the map is away", async () => {
    await show();
    await blur();

    expect(screen.getByTestId("map-top-bar")).toBeOnTheScreen();
    expect(screen.getByTestId("map-screen")).toBeOnTheScreen();
  });

  it("mounts the map again on return", async () => {
    await show();
    await mapReady();
    await blur();

    await refocus();

    expect(screen.getByTestId("trail-markers-map")).toBeOnTheScreen();
  });
});

describe("MapScreen — opening on the user", () => {
  it("waits for the map before moving the camera", async () => {
    await show();

    expect(mockFlyTo).not.toHaveBeenCalled();
  });

  it("glides to the user once the map is ready", async () => {
    await show();

    await mapReady();

    expect(mockFlyTo).toHaveBeenCalledWith({ center: [HERE.longitude, HERE.latitude], zoom: 12, duration: 1000 });
  });

  // The fallback is Borås, not the user — gliding to it would present a guess as a fix.
  it("does not glide when there is no real fix", async () => {
    mockLocation = BORAS_FALLBACK;
    await show();

    await mapReady();

    expect(mockFlyTo).not.toHaveBeenCalled();
  });

  it("does not glide before the location arrives", async () => {
    mockLocation = null;
    await show();

    await mapReady();

    expect(mockFlyTo).not.toHaveBeenCalled();
  });

  it("glides once the location turns up late", async () => {
    mockLocation = null;
    await show();
    await mapReady();

    mockLocation = HERE;
    await toggleFilter("Vindskydd");

    expect(mockFlyTo).toHaveBeenCalledWith({ center: [HERE.longitude, HERE.latitude], zoom: 12, duration: 1000 });
  });

  // Centres on the first fix only; a later fix must not move a camera the user has panned.
  it("glides only once, however the location is refreshed", async () => {
    await show();
    await mapReady();

    mockLocation = { latitude: 58.9, longitude: 11.1, isFallback: false };
    await toggleFilter("Vindskydd");

    expect(mockFlyTo).toHaveBeenCalledTimes(1);
  });

  it("does not glide again on a return visit", async () => {
    await show();
    await mapReady();
    await blur();
    await refocus();
    await mapReady();

    mockLocation = { latitude: 58.9, longitude: 11.1, isFallback: false };
    await toggleFilter("Vindskydd");

    expect(mockFlyTo).toHaveBeenCalledTimes(1);
  });
});

describe("MapScreen — the remembered view", () => {
  it("seeds the camera from a cached fix, so a warm return skips the Borås flash", async () => {
    await show();

    expect(map().initialViewState).toEqual({ center: [HERE.longitude, HERE.latitude], zoom: 12 });
  });

  it("leaves the camera to the map's own default when there is no real fix", async () => {
    mockLocation = BORAS_FALLBACK;
    await show();

    expect(map().initialViewState).toBeUndefined();
  });

  it("reopens where the user left off", async () => {
    await show();
    await mapReady();
    await pan(13.5, { center: [11.9, 58.1], bearing: 30, pitch: 15 });

    await blur();
    await refocus();

    expect(map().initialViewState).toEqual({ center: [11.9, 58.1], zoom: 13.5, bearing: 30, pitch: 15 });
  });

  // The remembered view outranks the location fix on return to the tab.
  it("prefers the remembered view over the user's position", async () => {
    await show();
    await mapReady();
    await pan(9, { center: [11.9, 58.1] });

    await blur();
    await refocus();

    expect(map().initialViewState?.center).toEqual([11.9, 58.1]);
  });
});

describe("MapScreen — the carousel", () => {
  it("shows nothing until a cluster is tapped", async () => {
    await show();
    await mapReady();

    expect(screen.queryByTestId("trail-card-carousel")).not.toBeOnTheScreen();
  });

  it("opens on the tapped cluster's trails", async () => {
    await show();
    await mapReady();

    await openCluster(["t-1", "t-2", "t-3"]);

    expect(screen.getByTestId("trail-card-carousel")).toBeOnTheScreen();
    expect(mockCarousel.props?.identifiers).toEqual(["t-1", "t-2", "t-3"]);
  });

  // The ring marks which marker the open cards belong to.
  it("rings the tapped marker while the cards are open", async () => {
    await show();
    await mapReady();

    await openCluster(["t-1"]);

    expect(map().highlight).toEqual(TAP);
  });

  it("replaces the cards when another cluster is tapped", async () => {
    await show();
    await mapReady();
    await openCluster(["t-1"]);

    await openCluster(["t-7", "t-8"]);

    expect(mockCarousel.props?.identifiers).toEqual(["t-7", "t-8"]);
  });

  it("closes on the carousel's own close button", async () => {
    await show();
    await mapReady();
    await openCluster(["t-1"]);

    await act(async () => mockCarousel.props?.onClose());

    expect(screen.queryByTestId("trail-card-carousel")).not.toBeOnTheScreen();
  });

  it("drops the ring when the cards close", async () => {
    await show();
    await mapReady();
    await openCluster(["t-1"]);

    await act(async () => mockCarousel.props?.onClose());

    expect(map().highlight).toBeNull();
  });

  it("closes on a tap anywhere else on the map", async () => {
    await show();
    await mapReady();
    await openCluster(["t-1"]);

    await act(async () => map().onDismiss());

    expect(screen.queryByTestId("trail-card-carousel")).not.toBeOnTheScreen();
  });

  // Two controls in the same corner: the locate button steps aside for the cards.
  it("hides the locate button behind the open cards", async () => {
    await show();
    await mapReady();

    await openCluster(["t-1"]);

    expect(screen.queryByTestId("center-on-user")).not.toBeOnTheScreen();
  });

  it("brings the locate button back once they close", async () => {
    await show();
    await mapReady();
    await openCluster(["t-1"]);

    await act(async () => mockCarousel.props?.onClose());

    expect(screen.getByTestId("center-on-user")).toBeOnTheScreen();
  });
});

describe("MapScreen — the attribution button clears the cards", () => {
  it("sits in the corner while nothing covers it", async () => {
    await show();

    expect(map().attributionPosition).toEqual({ bottom: SCREEN_PADDING, left: SCREEN_PADDING });
  });

  // Card height varies with content, so the lift is measured rather than assumed.
  it("lifts above the measured card height", async () => {
    await show();
    await mapReady();
    await openCluster(["t-1"]);

    await act(async () => mockCarousel.props?.onMeasure(180));

    expect(map().attributionPosition?.bottom).toBe(180 + SCREEN_PADDING);
  });

  it("drops back down when the cards close", async () => {
    await show();
    await mapReady();
    await openCluster(["t-1"]);
    await act(async () => mockCarousel.props?.onMeasure(180));

    await act(async () => mockCarousel.props?.onClose());

    expect(map().attributionPosition?.bottom).toBe(SCREEN_PADDING);
  });
});

describe("MapScreen — the zoom band that dismisses the cards", () => {
  it("keeps the cards while the cluster still holds together", async () => {
    await show();
    await mapReady();
    await pan(10);
    await openCluster(["t-1", "t-2"], 13);

    await pan(12);

    expect(screen.getByTestId("trail-card-carousel")).toBeOnTheScreen();
  });

  it("dismisses them once the cluster splits", async () => {
    await show();
    await mapReady();
    await pan(10);
    await openCluster(["t-1", "t-2"], 13);

    await pan(13);

    expect(screen.queryByTestId("trail-card-carousel")).not.toBeOnTheScreen();
  });

  it("dismisses them once it merges into a bigger cluster", async () => {
    await show();
    await mapReady();
    await pan(10);
    await openCluster(["t-1", "t-2"], 13);

    await pan(9.5);

    expect(screen.queryByTestId("trail-card-carousel")).not.toBeOnTheScreen();
  });

  // A lone trail never splits, so zooming in on it is not a reason to dismiss it.
  it("lets a single trail's card survive any zoom-in", async () => {
    await show();
    await mapReady();
    await pan(10);
    await openCluster(["t-1"]);

    await pan(16);

    expect(screen.getByTestId("trail-card-carousel")).toBeOnTheScreen();
  });

  it("still dismisses a single trail's card on zoom-out", async () => {
    await show();
    await mapReady();
    await pan(10);
    await openCluster(["t-1"]);

    await pan(9.5);

    expect(screen.queryByTestId("trail-card-carousel")).not.toBeOnTheScreen();
  });

  // The restore on return is a programmatic move, so it does not dismiss the cards.
  it("ignores a camera move the user did not make", async () => {
    await show();
    await mapReady();
    await pan(10);
    await openCluster(["t-1", "t-2"], 13);

    await pan(18, { userInteraction: false });

    expect(screen.getByTestId("trail-card-carousel")).toBeOnTheScreen();
  });

  it("keeps the cards through a pan at an unchanged zoom", async () => {
    await show();
    await mapReady();
    await pan(10);
    await openCluster(["t-1", "t-2"], 13);

    await pan(10, { center: [11.1, 59.2] });

    expect(screen.getByTestId("trail-card-carousel")).toBeOnTheScreen();
  });

  // Nothing has reported a zoom yet, so there is no band to leave.
  it("never dismisses cards opened before any zoom was known", async () => {
    await show();
    await mapReady();
    await openCluster(["t-1", "t-2"], 13);

    await pan(18);

    expect(screen.getByTestId("trail-card-carousel")).toBeOnTheScreen();
  });
});

describe("MapScreen — leaving for a trail", () => {
  it("opens the trail page from a card", async () => {
    await show();
    await mapReady();
    await openCluster(["t-1"]);

    await act(async () => mockCarousel.props?.onReadMore("t-1"));

    expect(mockNavigate).toHaveBeenCalledWith({
      pathname: "/(tabs)/(map)/trail/[identifier]",
      params: { identifier: "t-1" },
    });
  });

  it("opens the follow view from a card", async () => {
    await show();
    await mapReady();
    await openCluster(["t-1"]);

    await act(async () => mockCarousel.props?.onShowOnMap("t-1"));

    expect(mockNavigate).toHaveBeenCalledWith({
      pathname: "/(tabs)/(map)/follow/[identifier]",
      params: { identifier: "t-1" },
    });
  });

  // A double tap on a card would otherwise push the same screen twice.
  it("swallows a second tap inside the debounce window", async () => {
    await show();
    await mapReady();
    await openCluster(["t-1"]);

    await act(async () => mockCarousel.props?.onReadMore("t-1"));
    mockNow += 200;
    await act(async () => mockCarousel.props?.onReadMore("t-1"));

    expect(mockNavigate).toHaveBeenCalledTimes(1);
  });

  it("lets a deliberate second tap through", async () => {
    await show();
    await mapReady();
    await openCluster(["t-1"]);

    await act(async () => mockCarousel.props?.onReadMore("t-1"));
    mockNow += 600;
    await act(async () => mockCarousel.props?.onReadMore("t-1"));

    expect(mockNavigate).toHaveBeenCalledTimes(2);
  });

  it("guards the follow view against the read-more tap that preceded it", async () => {
    await show();
    await mapReady();
    await openCluster(["t-1"]);

    await act(async () => mockCarousel.props?.onReadMore("t-1"));
    mockNow += 100;
    await act(async () => mockCarousel.props?.onShowOnMap("t-1"));

    expect(mockNavigate).toHaveBeenCalledTimes(1);
  });
});

describe("MapScreen — the marker filter", () => {
  it("starts with curated and user trails", async () => {
    await show();

    expect(map().filter).toEqual({
      trails: true,
      contributions: true,
      swimming: false,
      shelters: false,
      firePits: false,
      accessibility: false,
    });
  });

  it("hands the map the category the user switched on", async () => {
    await show();
    await mapReady();

    await toggleFilter("Badplatser");

    expect(map().filter).toEqual({
      trails: true,
      contributions: true,
      swimming: true,
      shelters: false,
      firePits: false,
      accessibility: false,
    });
  });

  it("hands the map the category the user switched off", async () => {
    await show();
    await mapReady();

    await toggleFilter("Leder");

    expect(map().filter.trails).toBe(false);
  });
});

describe("MapScreen — the locate button", () => {
  it("is there once there is somewhere to fly to", async () => {
    await show();

    expect(screen.getByTestId("center-on-user")).toBeOnTheScreen();
  });

  // Borås is the fallback, not the user, so the button goes muted rather than flying.
  it("goes muted while the position is only the fallback", async () => {
    mockLocation = BORAS_FALLBACK;
    await show();

    expect(screen.getByTestId("center-on-user")).toHaveStyle({
      backgroundColor: AppDefaultTheme.colors.surface,
      borderColor: AppDefaultTheme.colors.outline,
    });
  });

  it("flies to the user, closer in than the opening glide", async () => {
    await show();
    await mapReady();
    mockFlyTo.mockClear();

    await user.press(screen.getByRole("button", { name: "Visa min position" }));

    expect(mockFlyTo).toHaveBeenCalledWith({ center: [HERE.longitude, HERE.latitude], zoom: 14, duration: 800 });
  });

  it("sits clear of the tab bar in the bottom-right corner", async () => {
    await show();

    expect(screen.getByTestId("center-on-user")).toHaveStyle({
      position: "absolute",
      bottom: 18,
      right: 15,
      borderRadius: 999,
      borderWidth: 2,
    });
  });

  // The basemap is always light, so the control keeps the light palette in dark mode.
  it("keeps the light control palette in dark mode", async () => {
    await show(AppDarkTheme);

    expect(screen.getByTestId("center-on-user")).toHaveStyle({
      backgroundColor: AppDefaultTheme.colors.primary,
      borderColor: AppDefaultTheme.colors.onPrimary,
    });
    expect(AppDarkTheme.colors.primary).not.toBe(AppDefaultTheme.colors.primary);
  });
});
