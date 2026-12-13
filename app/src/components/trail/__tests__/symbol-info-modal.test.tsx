// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import SymbolInfoModal from "@/components/trail/symbol-info-modal";
import { BORDER_RADIUS } from "@/constants/constants";
import { AppDarkTheme, AppDefaultTheme } from "@/constants/theme";
import { getByType } from "@/test/composites";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent } from "@testing-library/react-native";
import { Image } from "expo-image";
import { Dimensions, StyleSheet } from "react-native";

const user = userEvent.setup();

const { width: WIDTH, height: HEIGHT } = Dimensions.get("screen");
const TITLE = "Ledmarkering";
const SYMBOL_URL = "https://media.stigvidd.se/symbols/bla-trekant.png";

const onDismiss = jest.fn();

function show({ imageUrl = SYMBOL_URL, symbol = "Blå trekant", visible = true, theme = AppDefaultTheme } = {}) {
  return renderWithProviders(
    <SymbolInfoModal imageUrl={imageUrl} symbol={symbol} visible={visible} onDismiss={onDismiss} />,
    { theme },
  );
}

it("shows the symbol the trail is marked with, whole", async () => {
  await show();

  const image = getByType(Image);
  expect(image.props.source).toBe(SYMBOL_URL);
  expect(image.props.contentFit).toBe("contain");
  expect(StyleSheet.flatten(image.props.style)).toMatchObject({ height: HEIGHT * 0.3, width: WIDTH * 0.55 });
});

it("names the symbol and explains what it is for", async () => {
  await show();

  expect(screen.getByText(TITLE)).toBeOnTheScreen();
  expect(screen.getByText("Blå trekant")).toBeOnTheScreen();
  expect(screen.getByText(/^Leden är märkt i terrängen med den här symbolen/)).toBeOnTheScreen();
});

// A trail can carry a symbol image without a name for it.
it("leaves out the caption when the trail has no symbol text", async () => {
  await show({ symbol: "" });

  expect(screen.queryByTestId("symbol-info-caption")).not.toBeOnTheScreen();
  expect(screen.getByTestId("symbol-info-image-frame")).toBeOnTheScreen();
});

it("stays out of sight until it is opened", async () => {
  await show({ visible: false });

  expect(screen.queryByText(TITLE)).not.toBeOnTheScreen();
});

it("closes from the cross", async () => {
  await show();

  await user.press(screen.getByRole("button", { name: "Stäng" }));

  expect(onDismiss).toHaveBeenCalled();
});

// The seeded symbols are stand-ins and have to say so.
it("badges a mock symbol as an example image", async () => {
  await show({ imageUrl: "https://inkaben.se/stigvidd/mock/mock-trail-symbol.png" });

  expect(screen.getByTestId("example-image-overlay")).toBeOnTheScreen();
});

it("leaves a real symbol unbadged", async () => {
  await show();

  expect(screen.queryByTestId("example-image-overlay")).not.toBeOnTheScreen();
});

it("marks the dialog itself with a signpost", async () => {
  await show();

  expect(screen.getByTestId("icon-sign-direction", { includeHiddenElements: true })).toBeOnTheScreen();
});

// The symbol is a flat graphic, often on white, so it needs a panel of its own.
it("sets the symbol on a panel of its own, in both themes", async () => {
  const { unmount } = await show();
  expect(screen.getByTestId("symbol-info-image-frame")).toHaveStyle({
    backgroundColor: AppDefaultTheme.colors.secondaryContainer,
    borderRadius: BORDER_RADIUS,
    overflow: "hidden",
  });

  await unmount();
  await show({ theme: AppDarkTheme });
  expect(screen.getByTestId("symbol-info-image-frame")).toHaveStyle({
    backgroundColor: AppDarkTheme.colors.secondaryContainer,
  });
});
