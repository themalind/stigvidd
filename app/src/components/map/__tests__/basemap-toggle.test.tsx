// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { basemapAtom, loadBasemap } from "@/atoms/basemap-atom";
import BasemapToggle from "@/components/map/basemap-toggle";
import Map from "@/components/map/map";
import { getMapStyle } from "@/components/map/map-style";
import { getByType } from "@/test/composites";
import { renderWithProviders } from "@/test/render";
import { onlineManager } from "@tanstack/react-query";
import { act, screen, userEvent } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { ActivityIndicator } from "react-native-paper";

const user = userEvent.setup();

async function show(initial: "outdoor" | "satellite" = "outdoor") {
  await renderWithProviders(
    <>
      <Map />
      <BasemapToggle />
    </>,
    { initialAtoms: [[basemapAtom, initial]] },
  );
}

function mapStyle() {
  return screen.getByTestId("maplibre-Map").props.mapStyle;
}

function coverColour() {
  return StyleSheet.flatten(screen.getByTestId("map-loading-cover").props.style).backgroundColor;
}

function spinnerColour() {
  return getByType(ActivityIndicator).props.color;
}

it("covers the loading map in the chosen map's own colours, dark for satellite", async () => {
  await show();
  expect(coverColour()).toBe("#F0F3EC");
  expect(spinnerColour()).toBe("#4F5D48");

  await act(async () => {
    await user.press(screen.getByRole("button", { name: "Visa satellitkarta" }));
  });

  expect(coverColour()).toBe("#26302A");
  expect(spinnerColour()).toBe("#C9D4C2");
});

it("offers satellite while the outdoor map shows", async () => {
  await show();

  expect(mapStyle()).toBe(getMapStyle("outdoor"));
  expect(screen.getByLabelText("Visa satellitkarta")).toBeOnTheScreen();
});

it("switches the map to satellite and remembers it", async () => {
  await show();

  await act(async () => {
    await user.press(screen.getByRole("button", { name: "Visa satellitkarta" }));
  });

  expect(mapStyle()).toBe(getMapStyle("satellite"));
  expect(screen.getByLabelText("Visa terrängkarta")).toBeOnTheScreen();
  await expect(loadBasemap()).resolves.toBe("satellite");
});

it("switches back to the outdoor map", async () => {
  await show("satellite");

  await act(async () => {
    await user.press(screen.getByRole("button", { name: "Visa terrängkarta" }));
  });

  expect(mapStyle()).toBe(getMapStyle("outdoor"));
  await expect(loadBasemap()).resolves.toBe("outdoor");
});

it("uses MapTiler's hybrid style for satellite", () => {
  expect(getMapStyle("satellite")).toContain("/maps/hybrid-v4/style.json");
  expect(getMapStyle("outdoor")).not.toBe(getMapStyle("satellite"));
});

// A style that was never loaded cannot be fetched offline, and the map would go blank. keep-comment: why offline is blocked
it("keeps the current map while offline", async () => {
  onlineManager.setOnline(false);
  await show();

  await act(async () => {
    await user.press(screen.getByRole("button", { name: "Visa satellitkarta" }));
  });

  expect(mapStyle()).toBe(getMapStyle("outdoor"));
  expect(screen.getByTestId("basemap-toggle")).toBeDisabled();
  await expect(loadBasemap()).resolves.toBe("outdoor");
});
