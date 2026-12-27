// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { setPlatform } from "@/test/platform";
import ScreenHeader from "@/components/layout/screen-header";
import { SCREEN_PADDING } from "@/constants/constants";
import { renderWithProviders } from "@/test/render";
import { screen, within } from "@testing-library/react-native";
import { Text } from "react-native";

describe("on iOS", () => {
  beforeEach(() => {
    setPlatform("ios");
  });

  it("puts the back button, icon, title and actions on one row", async () => {
    await renderWithProviders(
      <ScreenHeader title="Mina favoriter" icon={<Text>hjärta</Text>} actions={<Text>sök</Text>} />,
    );

    const bar = screen.getByTestId("screen-header-bar");
    expect(bar).toHaveStyle({ flexDirection: "row" });
    expect(within(bar).getByTestId("back-button")).toBeOnTheScreen();
    expect(within(bar).getByText("hjärta")).toBeOnTheScreen();
    expect(within(bar).getByRole("header", { name: "Mina favoriter" })).toHaveStyle({ fontSize: 16 });
    expect(within(bar).getByText("sök")).toBeOnTheScreen();
  });

  it("spaces the title from the back button once, by the row's gap", async () => {
    await renderWithProviders(<ScreenHeader title="Tema" />);

    expect(screen.getByTestId("screen-header-bar")).toHaveStyle({ gap: 8 });
    expect(screen.getByTestId("back-button")).not.toHaveStyle({ marginRight: 8 });
  });

  it("keeps the same edge on every screen", async () => {
    await renderWithProviders(<ScreenHeader title="Tema" />);

    expect(screen.getByTestId("screen-header")).toHaveStyle({ paddingHorizontal: SCREEN_PADDING });
  });

  it("keeps the back button 16 from the status bar, centred in its row", async () => {
    await renderWithProviders(<ScreenHeader title="Tema" />);

    expect(screen.getByTestId("screen-header")).toHaveStyle({ paddingTop: 14 });
    expect(screen.getByTestId("screen-header-bar")).toHaveStyle({ minHeight: 44, alignItems: "center" });
    expect(screen.getByTestId("back-button")).toHaveStyle({ height: 40 });
  });

  it("shows only the back button when the screen has no title of its own", async () => {
    await renderWithProviders(<ScreenHeader />);

    expect(screen.getByTestId("back-button")).toBeOnTheScreen();
    expect(screen.queryByRole("header")).not.toBeOnTheScreen();
  });

  it("shows a subtitle under the title", async () => {
    await renderWithProviders(<ScreenHeader title="Kvarnstigen" subtitle="Borås" subtitleIcon="map-marker" />);

    expect(within(screen.getByTestId("screen-header-subtitle")).getByText("Borås")).toBeOnTheScreen();
  });

  it("lets touches through where there is no button", async () => {
    await renderWithProviders(<ScreenHeader title="Tema" />);

    expect(screen.getByTestId("screen-header").props.pointerEvents).toBe("box-none");
    expect(screen.getByTestId("screen-header-bar").props.pointerEvents).toBe("box-none");
  });
});

describe("on Android", () => {
  beforeEach(() => {
    setPlatform("android");
  });

  it("shows the same title with no back button, since the phone has its own", async () => {
    await renderWithProviders(<ScreenHeader title="Tema" />);

    expect(screen.queryByTestId("back-button")).not.toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "Tema" })).toHaveStyle({ fontSize: 16 });
  });

  it("keeps the empty row on a screen with no title, so content starts where it does on iOS", async () => {
    await renderWithProviders(<ScreenHeader />);

    expect(screen.getByTestId("screen-header-bar")).toHaveStyle({ minHeight: 44 });
  });
});
