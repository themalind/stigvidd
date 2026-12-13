// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import MapFilterMenu, { MAP_TAB_FILTER_ITEMS } from "@/components/map/map-filter-menu";
import { MARKER_COLORS, SWIMMING_MARKER_COLORS } from "@/components/map/marker-styles";
import { SURFACE_BORDER_RADIUS } from "@/constants/constants";
import { AppDarkTheme, AppDefaultTheme } from "@/constants/theme";
import { MapMarkerFilter } from "@/data/types";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent } from "@testing-library/react-native";
import { useState } from "react";

const user = userEvent.setup();

const onChange = jest.fn();

const NOTHING_ON: MapMarkerFilter = {
  trails: false,
  contributions: false,
  swimming: false,
  shelters: false,
  firePits: false,
  accessibility: false,
};
const ALL_ON: MapMarkerFilter = {
  trails: true,
  contributions: true,
  swimming: true,
  shelters: true,
  firePits: true,
  accessibility: true,
};

function Menu({ filter }: { filter: MapMarkerFilter }) {
  const [open, setOpen] = useState(false);
  return (
    <MapFilterMenu
      filter={filter}
      onChange={onChange}
      items={MAP_TAB_FILTER_ITEMS}
      open={open}
      onOpenChange={setOpen}
    />
  );
}

function show(
  filter: Partial<MapMarkerFilter> = {},
  theme: typeof AppDefaultTheme | typeof AppDarkTheme = AppDefaultTheme,
) {
  return renderWithProviders(<Menu filter={{ ...NOTHING_ON, ...filter }} />, { theme });
}

async function open() {
  await user.press(screen.getByRole("button", { name: /^Filter/ }));
}

// The map is the point; the menu is a pill until it is asked for.
it("starts collapsed, showing only the pill", async () => {
  await show();

  expect(screen.getByText("Filter")).toBeOnTheScreen();
  expect(screen.queryByTestId("map-filter-panel")).not.toBeOnTheScreen();
  expect(screen.queryByText("Leder")).not.toBeOnTheScreen();
});

it("tells a screen reader each category is a checkbox, and whether it is ticked", async () => {
  await show({ swimming: true });

  await open();

  expect(screen.getByRole("checkbox", { name: /Badplatser/, checked: true })).toBeOnTheScreen();
  expect(screen.getByRole("checkbox", { name: /Vindskydd/, checked: false })).toBeOnTheScreen();
  expect(screen.getAllByRole("checkbox")).toHaveLength(MAP_TAB_FILTER_ITEMS.length);
});

it("tells a screen reader the pill is a button that opens and closes the panel", async () => {
  await show();

  expect(screen.getByRole("button", { name: /Filter/, expanded: false })).toBeOnTheScreen();
  await open();
  expect(screen.getByRole("button", { name: /Filter/, expanded: true })).toBeOnTheScreen();
});

it("opens on the pill and lists every category", async () => {
  await show();

  await open();

  expect(screen.getByText("Leder")).toBeOnTheScreen();
  expect(screen.getByText("Vindskydd")).toBeOnTheScreen();
  expect(screen.getByText("Grillplatser")).toBeOnTheScreen();
  expect(screen.getByText("Tillgänglighet")).toBeOnTheScreen();
});

it("closes again on a second press", async () => {
  await show();

  await open();
  await open();

  expect(screen.queryByTestId("map-filter-panel")).not.toBeOnTheScreen();
});

it("turns the chevron over while it is open", async () => {
  await show();

  expect(screen.getByTestId("icon-keyboard-arrow-down")).toBeOnTheScreen();

  await open();

  expect(screen.getByTestId("icon-keyboard-arrow-up")).toBeOnTheScreen();
  expect(screen.queryByTestId("icon-keyboard-arrow-down")).not.toBeOnTheScreen();
});

// The badge is how a closed menu says the map is showing less than everything.
it("counts the filters that are on", async () => {
  await show({ trails: true, shelters: true });

  expect(screen.getByText("2")).toBeOnTheScreen();
});

it("counts all six", async () => {
  await show(ALL_ON);

  expect(screen.getByText("6")).toBeOnTheScreen();
});

it("shows no badge when nothing is filtered on", async () => {
  await show(NOTHING_ON);

  expect(screen.queryByText("0")).not.toBeOnTheScreen();
});

it("turns on the category that was pressed, and leaves the others alone", async () => {
  await show({ shelters: true });

  await open();
  await user.press(screen.getByRole("checkbox", { name: "Leder" }));

  expect(onChange).toHaveBeenCalledWith({ ...NOTHING_ON, trails: true, shelters: true });
});

it("turns off a category that is already on", async () => {
  await show(ALL_ON);

  await open();
  await user.press(screen.getByRole("checkbox", { name: "Grillplatser" }));

  expect(onChange).toHaveBeenCalledWith({ ...ALL_ON, firePits: false });
});

// Accessibility filters every category rather than being one of its own.
it("treats accessibility as a filter like any other to toggle", async () => {
  await show();

  await open();
  await user.press(screen.getByRole("checkbox", { name: "Tillgänglighet" }));

  expect(onChange).toHaveBeenCalledWith({ ...NOTHING_ON, accessibility: true });
});

it("ticks the boxes of the categories that are on", async () => {
  await show({ trails: true, firePits: true });

  await open();

  expect(screen.getAllByTestId("icon-check-box")).toHaveLength(2);
  expect(screen.getAllByTestId("icon-check-box-outline-blank")).toHaveLength(4);
});

// The swatch is a legend: it has to be the colour that category's pin is drawn in.
it("draws each category's swatch in that category's marker colour", async () => {
  await show();

  await open();

  expect(screen.getByTestId("map-filter-dot-trails")).toHaveStyle({
    backgroundColor: MARKER_COLORS.trails.fill,
    borderColor: MARKER_COLORS.trails.stroke,
  });
  expect(screen.getByTestId("map-filter-dot-shelters")).toHaveStyle({
    backgroundColor: MARKER_COLORS.shelters.fill,
  });
  expect(screen.getByTestId("map-filter-dot-firePits")).toHaveStyle({
    backgroundColor: MARKER_COLORS.firePits.fill,
  });
  expect(screen.getByTestId("map-filter-dot-swimming")).toHaveStyle({
    backgroundColor: SWIMMING_MARKER_COLORS.fill,
  });
});

// Accessibility has no pin on the map, so it gets its own icon instead of a swatch.
it("gives accessibility an icon rather than a colour swatch", async () => {
  await show();

  await open();

  expect(screen.queryByTestId("map-filter-dot-accessibility")).not.toBeOnTheScreen();
  expect(screen.getByTestId("icon-wheelchair-accessibility")).toBeOnTheScreen();
});

it("keeps the swatches the same in dark mode, since the basemap stays light", async () => {
  await show({}, AppDarkTheme);

  await open();

  expect(screen.getByTestId("map-filter-dot-trails")).toHaveStyle({ backgroundColor: MARKER_COLORS.trails.fill });
});

it("dims the label of a category that is switched off", async () => {
  await show({ trails: true });

  await open();

  expect(screen.getByText("Leder")).toHaveStyle({ color: AppDefaultTheme.colors.onSurface });
  expect(screen.getByText("Vindskydd")).toHaveStyle({ color: AppDefaultTheme.colors.onSurfaceVariant });
});

it("draws a ticked box in the accent colour and an empty one in the outline colour", async () => {
  await show({ trails: true });

  await open();

  expect(screen.getByTestId("icon-check-box").props.color).toBe(AppDefaultTheme.colors.primary);
  expect(screen.getAllByTestId("icon-check-box-outline-blank")[0]?.props.color).toBe(
    AppDefaultTheme.colors.outlineVariant,
  );
});

// Depth comes from elevation colour rather than a shadow, so the level matters.
it("lifts pill and panel onto the theme's second elevation level", async () => {
  await show();

  await open();

  expect(screen.getByTestId("map-filter-trigger")).toHaveStyle({
    backgroundColor: AppDefaultTheme.colors.elevation.level2,
  });
  expect(screen.getByTestId("map-filter-panel")).toHaveStyle({
    backgroundColor: AppDefaultTheme.colors.elevation.level2,
    borderRadius: SURFACE_BORDER_RADIUS,
    minWidth: 210,
  });
});

it("lifts them onto the dark theme's second elevation level too", async () => {
  await show({}, AppDarkTheme);

  await open();

  expect(screen.getByTestId("map-filter-panel")).toHaveStyle({
    backgroundColor: AppDarkTheme.colors.elevation.level2,
  });
});
