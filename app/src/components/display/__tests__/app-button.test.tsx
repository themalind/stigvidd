// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import AppButton from "@/components/display/app-button";
import { BORDER_RADIUS, SLIM_BUTTON_HEIGHT } from "@/constants/constants";
import { renderWithProviders } from "@/test/render";
import { screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

function content() {
  const label = screen.getByTestId("button-text");
  let node = label.parent;
  while (node && typeof node.type !== "string") node = node.parent;
  if (!node) throw new Error("expected the button's content view");
  return node;
}

test("has the app's corners and keeps a caller's own style", async () => {
  await renderWithProviders(
    <AppButton testID="button" mode="contained" style={{ paddingHorizontal: 6 }}>
      Spara
    </AppButton>,
  );

  expect(BORDER_RADIUS).toBe(5);
  expect(screen.getByTestId("button-container")).toHaveStyle({ borderRadius: BORDER_RADIUS, paddingHorizontal: 6 });
});

test("leaves the height to its text when it is not slim", async () => {
  await renderWithProviders(<AppButton testID="button">Spara</AppButton>);

  expect(StyleSheet.flatten(content().props.style).height).toBeUndefined();
});

test("draws its content at the slim height", async () => {
  await renderWithProviders(
    <AppButton slim testID="button" mode="contained">
      Gå med
    </AppButton>,
  );

  expect(SLIM_BUTTON_HEIGHT).toBe(32);
  expect(content()).toHaveStyle({ height: SLIM_BUTTON_HEIGHT });
});

test("keeps a caller's own content style on top", async () => {
  await renderWithProviders(
    <AppButton slim testID="button" contentStyle={{ flexDirection: "row-reverse" }}>
      Skapa
    </AppButton>,
  );

  expect(content()).toHaveStyle({ height: SLIM_BUTTON_HEIGHT, flexDirection: "row-reverse" });
});
