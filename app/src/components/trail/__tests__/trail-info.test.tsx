// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import TrailInfo from "@/components/trail/trail-info";
import { AppDarkTheme, AppDefaultTheme } from "@/constants/theme";
import { Trail } from "@/data/types";
import { getByType } from "@/test/composites";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent, waitFor } from "@testing-library/react-native";
import { Image } from "expo-image";
import { StyleSheet } from "react-native";

const user = userEvent.setup();

type Theme = typeof AppDefaultTheme | typeof AppDarkTheme;

const SYMBOL_URL = "https://media.stigvidd.se/symbols/bla-trekant.png";

const TRAIL = {
  identifier: "t1",
  name: "Knalleleden",
  trailSymbol: "Blå",
  trailLength: 8.5,
  classification: 2,
  accessibility: false,
  accessibilityInfo: "Kuperad terräng med rötter",
  description: "En fin led",
  city: "Borås",
} as Trail;

function show(overrides: Partial<Trail> = {}, theme: Theme = AppDefaultTheme) {
  return renderWithProviders(<TrailInfo trail={{ ...TRAIL, ...overrides }} />, { theme });
}

describe("what the panel states about the trail", () => {
  it("names every field it shows", async () => {
    await show();

    for (const label of ["Information", "Markering", "Längd", "Svårighetsgrad", "Tillgänglighet", "Variation"]) {
      expect(screen.getByText(label)).toBeOnTheScreen();
    }
  });

  it("shows the trail's own marking and variation text", async () => {
    await show();

    expect(screen.getByText("Blå")).toBeOnTheScreen();
    expect(screen.getByText("Kuperad terräng med rötter")).toBeOnTheScreen();
  });

  it("leaves out the variation row when the trail has none", async () => {
    await show({ accessibilityInfo: "" });

    expect(screen.queryByText("Variation")).not.toBeOnTheScreen();
  });

  it("calls a trail without a marking unmarked instead of leaving the value blank", async () => {
    await show({ trailSymbol: "" });

    expect(screen.getByText("Omarkerad")).toBeOnTheScreen();
  });

  // The API sends a number; the unit belongs to the screen, not to the data.
  it("gives the length its unit", async () => {
    await show();

    expect(screen.getByText("8.5 km")).toBeOnTheScreen();
  });

  it.each([
    [1, "Lätt"],
    [2, "Medel"],
    [3, "Svår"],
    [0, "Inte klassificerad"],
  ])("spells classification %i out as %s", async (classification, expected) => {
    await show({ classification });

    expect(screen.getByText(expected)).toBeOnTheScreen();
  });

  // Anything the import has not classified must read as unknown rather than as easy.
  it("treats an unexpected classification as unclassified", async () => {
    await show({ classification: 9 });

    expect(screen.getByText("Inte klassificerad")).toBeOnTheScreen();
  });

  it.each([
    [true, "Anpassad"],
    [false, "Ej anpassad"],
  ])("says %s accessibility as %s", async (accessibility, expected) => {
    await show({ accessibility });

    expect(screen.getByText(expected)).toBeOnTheScreen();
  });
});

describe("the explanations behind the info icons", () => {
  it("keeps them all closed until asked for", async () => {
    await show({ trailSymbolImage: SYMBOL_URL });

    expect(screen.queryByText("Svårighetsgrader")).not.toBeOnTheScreen();
    expect(screen.queryByTestId("difficulty-info-card")).not.toBeOnTheScreen();
    expect(screen.queryByTestId("accessibility-info-card")).not.toBeOnTheScreen();
    expect(screen.queryByTestId("symbol-info-image-frame")).not.toBeOnTheScreen();
  });

  it("opens the difficulty explanation", async () => {
    await show();

    await user.press(screen.getByRole("button", { name: "Svårighetsgrader" }));

    expect(screen.getByText("Svårighetsgrader")).toBeOnTheScreen();
  });

  it("offers no symbol explanation for a trail with no symbol image", async () => {
    await show();

    expect(screen.queryByTestId("trail-info-symbol-help")).not.toBeOnTheScreen();
  });

  it("opens the symbol explanation", async () => {
    await show({ trailSymbolImage: SYMBOL_URL });

    await user.press(screen.getByRole("button", { name: "Ledmarkering" }));

    expect(screen.getByText("Ledmarkering")).toBeOnTheScreen();
    expect(getByType(Image).props.source).toBe(SYMBOL_URL);
  });

  it("opens the accessibility explanation", async () => {
    await show();

    await user.press(screen.getByRole("button", { name: "Tillgänglighet" }));

    expect(screen.getAllByTestId("accessibility-info-card")).toHaveLength(2);
  });

  // One icon must not open the other panel.
  it("opens only the one that was asked for", async () => {
    await show();

    await user.press(screen.getByRole("button", { name: "Svårighetsgrader" }));

    expect(screen.queryByTestId("accessibility-info-card")).not.toBeOnTheScreen();
  });

  it("closes the difficulty explanation again", async () => {
    await show();

    await user.press(screen.getByRole("button", { name: "Svårighetsgrader" }));
    await user.press(screen.getByRole("button", { name: "Stäng" }));
    await waitFor(() => expect(screen.queryByText("Svårighetsgrader")).not.toBeOnTheScreen());
  });

  // The trail's own level is what the explanation is opened to check.
  it("marks the trail's own level in the explanation it opens", async () => {
    await show({ classification: 3 });

    await user.press(screen.getByRole("button", { name: "Svårighetsgrader" }));

    const cards = screen.getAllByTestId("difficulty-info-card");
    const highlighted = cards.filter(
      (card) => StyleSheet.flatten(card.props.style).borderColor === AppDefaultTheme.colors.primary,
    );
    expect(highlighted).toHaveLength(1);
  });

  // A 17pt glyph is smaller than a finger, so the touch target is the slop around it.
  it("gives each info icon a reachable touch target", async () => {
    await show({ trailSymbolImage: SYMBOL_URL });

    expect(screen.getByTestId("trail-info-difficulty-help").props.hitSlop).toBe(16);
    expect(screen.getByTestId("trail-info-accessibility-help").props.hitSlop).toBe(16);
    expect(screen.getByTestId("trail-info-symbol-help").props.hitSlop).toBe(16);
  });
});

describe("how the panel is drawn", () => {
  it("sits on the theme's surface", async () => {
    await show();

    expect(screen.getByTestId("trail-info")).toHaveStyle({ backgroundColor: AppDefaultTheme.colors.surface });
  });

  it("follows the dark theme too", async () => {
    await show({}, AppDarkTheme);

    expect(screen.getByTestId("trail-info")).toHaveStyle({ backgroundColor: AppDarkTheme.colors.surface });
  });

  // Labels are headings above their values, set small and in capitals.
  it("sets the field labels as small capitals", async () => {
    await show();

    expect(screen.getByText("Markering")).toHaveStyle({
      fontSize: 11,
      textTransform: "uppercase",
      letterSpacing: 0.5,
      fontWeight: "600",
    });
  });
});
