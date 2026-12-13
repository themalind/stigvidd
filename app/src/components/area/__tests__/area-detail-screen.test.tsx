// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { cityArea } from "@/test/fixtures/area";
import { track } from "@/services/analytics";
import { getAreaByIdentifier } from "@/api/areas";
import { setPlatform } from "@/test/platform";
import { drainTimers } from "@/test/flush";
import AreaDetailScreen from "@/components/area/area-detail-screen";
import { HOME_AREA_ROUTES } from "@/components/area/area-routes";
import { SCREEN_PADDING } from "@/constants/constants";
import { AppDarkTheme, AppDefaultTheme } from "@/constants/theme";
import { CityArea, CityAreaTrail, Facility, FacilityType } from "@/data/types";
import { getByType, queryAllByType, queryByType } from "@/test/composites";
import { renderWithProviders } from "@/test/render";
import { act, screen, userEvent, within } from "@testing-library/react-native";
import { Image } from "expo-image";
import { ActivityIndicator, StyleSheet, Text } from "react-native";

const user = userEvent.setup();

const mockGetArea = jest.mocked(getAreaByIdentifier);
const mockNavigate = jest.fn();

jest.mock("@/api/areas");

const mockTrack = jest.mocked(track);
jest.mock("@/services/analytics");

jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({ identifier: "kransmossen" }),
  router: {
    navigate: (...args: unknown[]) => mockNavigate(...args),
    back: jest.fn(),
  },
}));

function facility(overrides: Partial<Facility> = {}): Facility {
  return {
    identifier: "f-1",
    name: "Grillplatsen vid sjön",
    facilityType: FacilityType.FirePit,
    isAccessible: false,
    ...overrides,
  };
}

// keep-comment: a position, which an accessible fire pit or shelter needs to be counted
const PLACED = { latitude: 57.72, longitude: 12.94 };

function trail(overrides: Partial<CityAreaTrail> = {}): CityAreaTrail {
  return {
    identifier: "t-1",
    name: "Kvarnstigen",
    trailLength: 4.2,
    classification: 1,
    averageRating: 4,
    ...overrides,
  };
}

function area(overrides: Partial<CityArea> = {}) {
  return cityArea({
    location: "Borås",
    description: "Ett friluftsområde med spår året runt.",
    imageUrl: "https://media.example/area.jpg",
    municipality: undefined,
    ...overrides,
  });
}

async function show(
  overrides: Partial<CityArea> = {},
  theme: typeof AppDefaultTheme | typeof AppDarkTheme = AppDefaultTheme,
) {
  mockGetArea.mockResolvedValue(area(overrides));
  const rendered = await renderWithProviders(<AreaDetailScreen routes={HOME_AREA_ROUTES} />, { theme });
  await screen.findByTestId("area-hero");
  return rendered;
}

// Paper's Icon hides itself from accessibility, so it needs includeHiddenElements.
function paperIcon(name: string) {
  return screen.queryByTestId(`icon-${name}`, { includeHiddenElements: true });
}

// A block with no content renders nothing at all: the column has gap: 20, so an empty <Text> is
// 20 px of blank space no text query can see.
function emptyTextNodes() {
  return queryAllByType(Text).filter((node) => {
    const children = node.props.children;
    return children === undefined || children === null || children === "";
  });
}

// A trail card carries a length too, so the summary is read from the stats row itself.
function stat(pattern: RegExp) {
  return within(screen.getByTestId("area-stats")).queryByText(pattern);
}

it("asks for the area named in the route", async () => {
  await show();

  expect(mockGetArea).toHaveBeenCalledWith("kransmossen");
});

it("counts the opening without saying which area", async () => {
  await show();

  expect(mockTrack).toHaveBeenCalledTimes(1);
  expect(mockTrack).toHaveBeenCalledWith("area.opened", {});
});

it("counts nothing while the area cannot be fetched", async () => {
  mockGetArea.mockReturnValue(new Promise(() => {}));
  await renderWithProviders(<AreaDetailScreen routes={HOME_AREA_ROUTES} />);

  expect(mockTrack).not.toHaveBeenCalled();
});

// A half-built hero over a missing name is worse than nothing to look at.
it("draws nothing but a spinner until the area is in", async () => {
  mockGetArea.mockReturnValue(new Promise(() => {}));
  await renderWithProviders(<AreaDetailScreen routes={HOME_AREA_ROUTES} />);

  expect(screen.queryByTestId("area-hero")).not.toBeOnTheScreen();
  expect(screen.queryByText("Kransmossen")).not.toBeOnTheScreen();
  expect(queryByType(ActivityIndicator)).not.toBeNull();
});

it("offers a retry instead of a blank page when the area cannot be fetched", async () => {
  mockGetArea.mockRejectedValue(new Error("network"));
  await renderWithProviders(<AreaDetailScreen routes={HOME_AREA_ROUTES} />);
  await screen.findByText("Försök igen");

  expect(screen.queryByTestId("area-hero")).not.toBeOnTheScreen();

  mockGetArea.mockResolvedValue(area());
  await user.press(screen.getByText("Försök igen"));
  await screen.findByTestId("area-hero");

  expect(screen.getByText("Kransmossen")).toBeOnTheScreen();
});

// react-query refuses an undefined result, so a 200 with no body reaches the screen as a failed query.
it("treats an empty response as an error rather than reading through it", async () => {
  mockGetArea.mockResolvedValue(undefined as unknown as CityArea);
  await renderWithProviders(<AreaDetailScreen routes={HOME_AREA_ROUTES} />);
  expect(await screen.findByText("Något gick fel")).toBeOnTheScreen();
  expect(screen.queryByTestId("area-hero")).not.toBeOnTheScreen();
});

it("shows the area's name, place and description", async () => {
  await show();

  expect(screen.getByText("Kransmossen")).toBeOnTheScreen();
  expect(screen.getByText("Borås")).toBeOnTheScreen();
  expect(screen.getByText("Ett friluftsområde med spår året runt.")).toBeOnTheScreen();
});

it("shows a place and description containing a colon as written", async () => {
  await show({ location: "Vy:n", description: "Läs mer:https://boras.se/friluftsliv" });

  expect(screen.getByText("Vy:n")).toBeOnTheScreen();
  expect(screen.getByText("Läs mer:https://boras.se/friluftsliv")).toBeOnTheScreen();
});

it("leaves the place row out when the area has no place", async () => {
  await show({ location: "" });

  expect(screen.getByText("Kransmossen")).toBeOnTheScreen();
  expect(screen.queryByText("Borås")).not.toBeOnTheScreen();
  // The pin would otherwise be drawn next to an empty line.
  expect(paperIcon("map-marker")).toBeNull();
});

it("leaves the description out rather than an empty paragraph", async () => {
  await show({ description: undefined });

  expect(screen.queryByText("Ett friluftsområde med spår året runt.")).not.toBeOnTheScreen();
  expect(emptyTextNodes()).toHaveLength(0);
});

// The title sits on the hero photo, so it is light in both themes.
it("keeps the hero a fixed height with a light title over the photo", async () => {
  await show({}, AppDarkTheme);

  expect(screen.getByTestId("area-hero")).toHaveStyle({ height: 260, width: "100%", justifyContent: "flex-end" });
  expect(screen.getByText("Kransmossen")).toHaveStyle({ color: "#fff", fontSize: 26 });
  expect(screen.getByText("Borås")).toHaveStyle({ color: "rgba(255,255,255,0.9)" });
});

it("shows the cover photo in the hero", async () => {
  await show();

  expect(getByType(Image).props.source).toEqual({ uri: "https://media.example/area.jpg" });
});

it("shows a plain surface in the hero for an area without a photo", async () => {
  await show({ imageUrl: undefined });

  expect(queryAllByType(Image)).toHaveLength(0);
  expect(screen.getByText("Kransmossen")).toBeOnTheScreen();
});

it("clamps a long area name to two lines and the place to one", async () => {
  await show();

  expect(screen.getByText("Kransmossen").props.numberOfLines).toBe(2);
  expect(screen.getByText("Borås").props.numberOfLines).toBe(1);
});

// keep-comment: Android has its own system back, so the photo carries no button there
it("puts the shared round back button over the hero on iOS only", async () => {
  await show();
  expect(screen.getByTestId("area-header")).toHaveStyle({ paddingHorizontal: SCREEN_PADDING });
  expect(within(screen.getByTestId("area-header")).getByTestId("back-button")).toBeOnTheScreen();

  setPlatform("android");
  await show();
  expect(screen.queryByTestId("back-button")).not.toBeOnTheScreen();
});

it("counts the trails and adds up their length", async () => {
  await show({ trails: [trail({ trailLength: 4.2 }), trail({ identifier: "t-2", trailLength: 9.1 })] });

  expect(stat(/2 leder/)).toBeTruthy();
  expect(stat(/13 km/)).toBeTruthy();
});

// Lengths are decimal kilometres and the summary is whole, so 11.5 rounds rather than truncates.
it("rounds the total rather than cutting it off", async () => {
  await show({ trails: [trail({ trailLength: 2.4 }), trail({ identifier: "t-2", trailLength: 9.1 })] });

  expect(stat(/12 km/)).toBeTruthy();
});

it("drops the stats row entirely for an area with no trails", async () => {
  await show({ trails: [] });

  expect(screen.queryByTestId("area-stats")).not.toBeOnTheScreen();
});

// A trail with no recorded length still counts as a trail; "0 km" says nothing.
it("names the trails but not a zero total", async () => {
  await show({ trails: [trail({ trailLength: 0 })] });

  expect(stat(/1 leder/)).toBeTruthy();
  expect(stat(/km/)).toBeNull();
});

it("hides the trail section for an area that has none", async () => {
  await show({ trails: [] });

  expect(screen.queryByText("Vandring, motion & promenadstigar")).not.toBeOnTheScreen();
});

it("lists each trail with its length, difficulty and rating", async () => {
  await show({ trails: [trail({ classification: 1, trailLength: 4.2, averageRating: 4.5 })] });

  expect(screen.getByText("Vandring, motion & promenadstigar")).toBeOnTheScreen();
  expect(screen.getByText("Kvarnstigen")).toBeOnTheScreen();
  expect(screen.getByText("4.2 km")).toBeOnTheScreen();
  expect(screen.getByText("Lätt")).toBeOnTheScreen();
  expect(screen.getByText("★ 4.5")).toBeOnTheScreen();
});

// The difficulty word alone is the whole cue for anyone who reads the shape instead.
it("marks each difficulty with its own icon", async () => {
  await show({
    trails: [
      trail({ identifier: "t-1", classification: 1 }),
      trail({ identifier: "t-2", classification: 2 }),
      trail({ identifier: "t-3", classification: 3 }),
    ],
  });

  expect(screen.getByTestId("icon-circle")).toBeOnTheScreen();
  expect(screen.getByTestId("icon-diamond")).toBeOnTheScreen();
  expect(screen.getByTestId("icon-triangle")).toBeOnTheScreen();
});

it("says a trail has no reviews rather than showing it zero stars", async () => {
  await show({ trails: [trail({ averageRating: 0 })] });

  expect(screen.getByText("Inga recensioner än")).toBeOnTheScreen();
  expect(screen.queryByText("★ 0.0")).not.toBeOnTheScreen();
});

it("opens the trail that was pressed", async () => {
  await show({ trails: [trail({ identifier: "t-9" })] });

  await user.press(screen.getByRole("button", { name: "Kvarnstigen 4.2 km Lätt ★ 4.0" }));

  expect(mockNavigate).toHaveBeenCalledWith({
    pathname: "/(tabs)/(home)/trail/[identifier]",
    params: { identifier: "t-9" },
  });
});

it("clamps a trail's description to two lines", async () => {
  await show({ trails: [trail({ description: "En stig längs ån, mestadels grus." })] });

  expect(screen.getByText("En stig längs ån, mestadels grus.").props.numberOfLines).toBe(2);
});

it("hides the facility section for an area that has none", async () => {
  await show({ facilities: [] });

  expect(screen.queryByText("Faciliteter")).not.toBeOnTheScreen();
});

it("leaves out the facility heading when no facility falls into a group", async () => {
  await show({ facilities: [facility({ facilityType: FacilityType.None })] });

  expect(screen.queryByText("Faciliteter")).not.toBeOnTheScreen();
});

it("groups the named facilities under the kind they are", async () => {
  await show({
    facilities: [
      facility({ identifier: "f-1", name: "Bryggan", facilityType: FacilityType.SwimmingArea }),
      facility({ identifier: "f-2", name: "Ryasjön", facilityType: FacilityType.FishingArea }),
      facility({ identifier: "f-3", name: "Rya åsar naturreservat", facilityType: FacilityType.NatureReserve }),
    ],
  });

  expect(screen.getByText("Faciliteter")).toBeOnTheScreen();
  expect(within(screen.getByTestId("facility-section-swim")).getByText("Bryggan")).toBeOnTheScreen();
  expect(within(screen.getByTestId("facility-section-fish")).getByText("Ryasjön")).toBeOnTheScreen();
  expect(
    within(screen.getByTestId("facility-section-pine-tree")).getByText("Rya åsar naturreservat"),
  ).toBeOnTheScreen();
});

// The imported names are near-identical ("Rya åsar - grillplats"), so fire pits and shelters are counted instead.
it("counts fire pits and shelters instead of listing their names", async () => {
  await show({
    facilities: [
      facility({ identifier: "f-1", name: "Rya åsar - grillplats", facilityType: FacilityType.FirePit }),
      facility({ identifier: "f-2", name: "Rya åsar - Grillplats ", facilityType: FacilityType.FirePit }),
      facility({ identifier: "f-3", name: "Rya åsar - vindskydd", facilityType: FacilityType.Shelter }),
    ],
  });

  expect(within(screen.getByTestId("facility-count-campfire")).getByText("2 grillplatser")).toBeOnTheScreen();
  expect(within(screen.getByTestId("facility-count-tent")).getByText("1 vindskydd")).toBeOnTheScreen();
  expect(screen.queryByText(/Rya åsar -/)).not.toBeOnTheScreen();
  expect(screen.queryByTestId("facility-section-campfire")).not.toBeOnTheScreen();
  expect(screen.queryByTestId("facility-section-tent")).not.toBeOnTheScreen();
});

it("uses the singular for a single fire pit", async () => {
  await show({ facilities: [facility({ facilityType: FacilityType.FirePit })] });

  expect(screen.getByText("1 grillplats")).toBeOnTheScreen();
});

// facilityType is a [Flags] bitmask: a fire pit under a shelter is 3 and counts as both.
it("counts a combined facility under every kind it carries", async () => {
  await show({
    facilities: [
      facility({ identifier: "f-1", facilityType: FacilityType.FirePit | FacilityType.Shelter }),
      facility({ identifier: "f-2", facilityType: FacilityType.FirePit }),
    ],
  });

  expect(within(screen.getByTestId("facility-count-campfire")).getByText("2 grillplatser")).toBeOnTheScreen();
  expect(within(screen.getByTestId("facility-count-tent")).getByText("1 vindskydd")).toBeOnTheScreen();
});

it("leaves out the counts for an area with neither fire pits nor shelters", async () => {
  await show({ facilities: [facility({ facilityType: FacilityType.SwimmingArea })] });

  expect(screen.queryByTestId("facility-count-campfire")).not.toBeOnTheScreen();
  expect(screen.queryByTestId("facility-count-tent")).not.toBeOnTheScreen();
});

it("leaves out the groups nothing falls into", async () => {
  await show({ facilities: [facility({ facilityType: FacilityType.FirePit })] });

  expect(screen.getByTestId("facility-count-campfire")).toBeOnTheScreen();
  expect(screen.queryByTestId("facility-count-tent")).not.toBeOnTheScreen();
  expect(screen.queryByTestId("facility-section-fish")).not.toBeOnTheScreen();
  expect(screen.queryByTestId("facility-section-swim")).not.toBeOnTheScreen();
  expect(screen.queryByTestId("facility-section-pine-tree")).not.toBeOnTheScreen();
});

it("names each group and heads it with its own icon", async () => {
  await show({
    facilities: [
      facility({ identifier: "f-1", facilityType: FacilityType.FirePit }),
      facility({ identifier: "f-2", facilityType: FacilityType.FishingArea }),
      facility({ identifier: "f-3", facilityType: FacilityType.NatureReserve }),
    ],
  });

  expect(screen.getByText("1 grillplats")).toBeOnTheScreen();
  expect(screen.getByText("Fiskevatten")).toBeOnTheScreen();
  expect(screen.getByText("Naturreservat")).toBeOnTheScreen();
  expect(screen.getByTestId("icon-campfire")).toBeOnTheScreen();
  expect(screen.getByTestId("icon-fish")).toBeOnTheScreen();
  expect(screen.getByTestId("icon-pine-tree")).toBeOnTheScreen();
});

it("lists every kind of facility on one surface, split by hairlines", async () => {
  await show({
    facilities: [
      facility({ identifier: "f-1", facilityType: FacilityType.FirePit }),
      facility({ identifier: "f-2", facilityType: FacilityType.Shelter }),
      facility({ identifier: "f-3", name: "Svalesjön", facilityType: FacilityType.SwimmingArea }),
    ],
  });

  const list = screen.getByTestId("facility-list");
  expect(within(list).getByTestId("facility-count-campfire")).toBeOnTheScreen();
  expect(within(list).getByTestId("facility-count-tent")).toBeOnTheScreen();
  expect(within(list).getByTestId("facility-section-swim")).toBeOnTheScreen();
  const rows = within(list).getAllByTestId("facility-list-row");
  expect(rows).toHaveLength(3);
  expect(rows[0]).not.toHaveStyle({ borderTopWidth: StyleSheet.hairlineWidth });
  expect(rows[1]).toHaveStyle({ borderTopWidth: StyleSheet.hairlineWidth });
  expect(rows[2]).toHaveStyle({ borderTopWidth: StyleSheet.hairlineWidth });
  expect(screen.getByTestId("facility-count-campfire")).not.toHaveStyle({ borderWidth: 1 });
});

// keep-comment: named places are listed, not counted, as the trails are; only fire pits and shelters get a number
it("heads a named group with its kind, not a count, above the places it lists", async () => {
  await show({
    facilities: [
      facility({ identifier: "f-1", name: "Svalesjön", facilityType: FacilityType.SwimmingArea }),
      facility({ identifier: "f-2", name: "Kypebadet", facilityType: FacilityType.SwimmingArea }),
    ],
  });

  const card = screen.getByTestId("facility-section-swim");
  expect(within(card).getByText("Badplatser")).toBeOnTheScreen();
  expect(within(card).getByTestId("icon-swim")).toBeOnTheScreen();
  expect(within(card).getByText("Svalesjön")).toBeOnTheScreen();
  expect(within(card).getByText("Kypebadet")).toBeOnTheScreen();
  expect(screen.queryByText(/\d badplats/)).not.toBeOnTheScreen();
  expect(within(card).getByText("Badplatser")).toHaveStyle({ fontFamily: "Inter_600SemiBold" });
  expect(within(card).getByText("Svalesjön")).toHaveStyle({ fontWeight: "500" });
  expect(within(card).getByText("Svalesjön")).not.toHaveStyle({ fontFamily: "Inter_600SemiBold" });
});

it("uses the singular kind for a single place", async () => {
  await show({ facilities: [facility({ name: "Hofsnäs badplats", facilityType: FacilityType.SwimmingArea })] });

  expect(within(screen.getByTestId("facility-section-swim")).getByText("Badplats")).toBeOnTheScreen();
});

it("shows a facility's description as written, colon and all", async () => {
  await show({
    facilities: [facility({ name: "Svalesjön", facilityType: FacilityType.SwimmingArea, description: "Brygga:ja" })],
  });

  expect(screen.getByText("Brygga:ja")).toBeOnTheScreen();
});

it("tags an accessible trail where it is listed", async () => {
  await show({
    trails: [trail({ identifier: "t-1", name: "Sjöslingan", isAccessible: true }), trail({ identifier: "t-2" })],
  });

  expect(screen.getByTestId("area-trail-accessible-t-1")).toHaveTextContent("Tillgänglig");
  expect(screen.queryByTestId("area-trail-accessible-t-2")).not.toBeOnTheScreen();
});

// keep-comment: fire pits and shelters are counted, never named, because the imported names are near-identical
it("counts the accessible fire pits and shelters without naming them", async () => {
  await show({
    facilities: [
      facility({ identifier: "f-1", name: "Rya åsar - grillplats", isAccessible: true, ...PLACED }),
      facility({
        identifier: "f-2",
        name: "Rya åsar - grillplats 2",
        facilityType: FacilityType.FirePit | FacilityType.Shelter,
        isAccessible: true,
        ...PLACED,
      }),
      facility({ identifier: "f-3", name: "Rya åsar - grillplats 3" }),
      facility({ identifier: "f-4", name: "Rya åsar - vindskydd", facilityType: FacilityType.Shelter }),
    ],
  });

  expect(screen.getByTestId("facility-count-campfire-accessible")).toHaveTextContent("2 tillgängliga");
  expect(screen.getByTestId("facility-count-tent-accessible")).toHaveTextContent("1 tillgänglig");
  expect(screen.queryByText(/Rya åsar - /)).not.toBeOnTheScreen();
});

it("opens the map on the accessible places from a counted row", async () => {
  await show({ facilities: [facility({ identifier: "f-1", isAccessible: true, ...PLACED })] });

  await user.press(screen.getByRole("button", { name: "1 grillplats 1 tillgänglig" }));

  expect(mockNavigate).toHaveBeenCalledWith({
    pathname: "/(tabs)/(home)/area/map/[identifier]",
    params: { identifier: "kransmossen", focus: "firePit" },
  });
});

// keep-comment: the map frames only placed facilities, so a link to one without a position would show the whole area
it("does not count an accessible fire pit the map cannot show", async () => {
  await show({ facilities: [facility({ identifier: "f-1", isAccessible: true })] });

  expect(screen.queryByTestId("facility-count-campfire-accessible")).not.toBeOnTheScreen();
  await user.press(screen.getByText("1 grillplats"));
  expect(mockNavigate).not.toHaveBeenCalled();
});

it("leaves a counted row without an accessible one untagged and inert", async () => {
  await show({ facilities: [facility({ identifier: "f-1" })] });

  expect(screen.queryByTestId("facility-count-campfire-accessible")).not.toBeOnTheScreen();
  await user.press(screen.getByText("1 grillplats"));
  expect(mockNavigate).not.toHaveBeenCalled();
});

it("tags an accessible swimming spot where it is named", async () => {
  await show({
    facilities: [
      facility({ identifier: "b-1", name: "Kypebadet", facilityType: FacilityType.SwimmingArea, isAccessible: true }),
    ],
  });

  expect(screen.getByTestId("facility-accessible-b-1")).toHaveTextContent("Tillgänglig");
});

it("shows a facility's place and description when it has them", async () => {
  await show({
    facilities: [
      facility({
        facilityType: FacilityType.FishingArea,
        location: "Vid norra parkeringen",
        description: "Fiskekort krävs.",
      }),
    ],
  });

  expect(screen.getByText("Vid norra parkeringen")).toBeOnTheScreen();
  expect(screen.getByText("Fiskekort krävs.")).toBeOnTheScreen();
  expect(screen.getByTestId("icon-map-marker")).toBeOnTheScreen();
});

it("leaves out the place row for a facility with no place", async () => {
  await show({
    facilities: [facility({ facilityType: FacilityType.FishingArea, location: undefined, description: undefined })],
  });

  expect(screen.getByText("Grillplatsen vid sjön")).toBeOnTheScreen();
  expect(screen.queryByTestId("icon-map-marker")).not.toBeOnTheScreen();
  expect(emptyTextNodes()).toHaveLength(0);
});

it("fills the screen on the theme's background", async () => {
  await show();

  expect(screen.getByTestId("area-screen")).toHaveStyle({
    flex: 1,
    backgroundColor: AppDefaultTheme.colors.background,
  });
});

it("fills the screen on the dark theme's background too", async () => {
  await show({}, AppDarkTheme);

  expect(screen.getByTestId("area-screen")).toHaveStyle({ backgroundColor: AppDarkTheme.colors.background });
});

// Everything below the hero shares one gutter; the hero's content is inset further to clear the rounded photo.
it("keeps the body text on one gutter", async () => {
  await show({ trails: [trail()] });

  expect(screen.getByText("Ett friluftsområde med spår året runt.")).toHaveStyle({
    paddingHorizontal: SCREEN_PADDING + 4,
  });
  expect(screen.getByText("Vandring, motion & promenadstigar")).toHaveStyle({
    paddingHorizontal: SCREEN_PADDING + 4,
  });
});

it("colours the section headings and stats for the theme it is drawn in", async () => {
  await show({ trails: [trail()] }, AppDarkTheme);

  expect(screen.getByText("Vandring, motion & promenadstigar")).toHaveStyle({
    color: AppDarkTheme.colors.onBackground,
  });
  expect(stat(/1 leder/)).toHaveStyle({ color: AppDarkTheme.colors.onBackground });
});

it("keeps the area on screen when a later refetch fails", async () => {
  const { queryClient } = await show();
  mockGetArea.mockRejectedValue(new TypeError("Network request failed"));
  await act(async () => {
    await queryClient.refetchQueries();
  });
  // Gives an error screen every tick it would need to replace the content. keep-comment: react-query notifies on a timer
  await drainTimers();

  expect(screen.getByTestId("area-hero")).toBeOnTheScreen();
  expect(screen.queryByText("Försök igen")).not.toBeOnTheScreen();
});

it("shows the area on a map once it has a boundary", async () => {
  await show({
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
  });

  expect(screen.getByText("På kartan")).toBeOnTheScreen();
  expect(screen.getByTestId("area-map")).toBeOnTheScreen();

  await user.press(screen.getByRole("button", { name: "Öppna karta" }));

  expect(mockNavigate).toHaveBeenCalledWith({
    pathname: "/(tabs)/(home)/area/map/[identifier]",
    params: { identifier: "kransmossen" },
  });
});

it("leaves the map out when nothing in the area has a position", async () => {
  await show({ boundary: null, facilities: [facility()], trails: [trail()] });

  expect(screen.queryByText("På kartan")).not.toBeOnTheScreen();
  expect(screen.queryByTestId("area-map")).not.toBeOnTheScreen();
});
