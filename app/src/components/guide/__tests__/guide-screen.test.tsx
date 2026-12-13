// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import GuideScreen from "@/components/guide/guide-screen";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent } from "@testing-library/react-native";
import { Linking } from "react-native";

const user = userEvent.setup();

beforeEach(() => {
  jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
});

it("opens on the section that matters most, with the rest folded away", async () => {
  await renderWithProviders(<GuideScreen />);

  expect(screen.getByText("Naturguide")).toBeOnTheScreen();
  // Allemansrätten is the one section that starts open, so its body is on screen.
  expect(screen.queryByText("Rätten att röra sig fritt i naturen")).not.toBeOnTheScreen();
  expect(screen.getByText("Naturreservat")).toBeOnTheScreen();
  expect(screen.getByText("Läs mer")).toBeOnTheScreen();
});

// A folded section shows its one-line summary; an open one shows its body instead.
it("swaps a section's summary for its body", async () => {
  await renderWithProviders(<GuideScreen />);

  // Allemansrätten starts open: body, no summary.
  expect(screen.getByText(/Allemansrätten är en unik svensk lag/)).toBeOnTheScreen();
  expect(screen.queryByText("Rätten att röra sig fritt i naturen")).not.toBeOnTheScreen();

  await user.press(screen.getByText("Allemansrätten"));

  expect(screen.queryByText(/Allemansrätten är en unik svensk lag/)).not.toBeOnTheScreen();
  expect(screen.getByText("Rätten att röra sig fritt i naturen")).toBeOnTheScreen();
});

it("folds and unfolds a section", async () => {
  await renderWithProviders(<GuideScreen />);

  // Closed: the summary is the only thing under the title.
  expect(screen.getByText("Läs mer")).toBeOnTheScreen();
  expect(screen.queryByText("SMHI — väderprognos")).not.toBeOnTheScreen();

  await user.press(screen.getByText("Läs mer"));
  expect(screen.getByText("SMHI — väderprognos")).toBeOnTheScreen();

  await user.press(screen.getByText("Läs mer"));
  expect(screen.queryByText("SMHI — väderprognos")).not.toBeOnTheScreen();
});

it("turns the chevron over with the section", async () => {
  await renderWithProviders(<GuideScreen />);

  // One section starts open, so one chevron already points up.
  expect(screen.getAllByTestId("icon-chevron-up")).toHaveLength(1);
  const folded = screen.getAllByTestId("icon-chevron-down").length;

  await user.press(screen.getByText("Läs mer"));

  expect(screen.getAllByTestId("icon-chevron-up")).toHaveLength(2);
  expect(screen.getAllByTestId("icon-chevron-down")).toHaveLength(folded - 1);
});

// A summary that wrapped would push the chevron out of the header row.
it("holds each summary to one line", async () => {
  await renderWithProviders(<GuideScreen />);
  await user.press(screen.getByText("Allemansrätten"));

  const summary = screen.getByText("Rätten att röra sig fritt i naturen");
  expect(summary.props.numberOfLines).toBe(1);
  expect(summary.props.ellipsizeMode).toBe("tail");
});

// The links come from the translation file as objects, so without returnObjects they render "[object Object]".
it("lists the reading links and opens the one that is pressed", async () => {
  await renderWithProviders(<GuideScreen />);

  await user.press(screen.getByText("Läs mer"));
  expect(screen.getByText("Allemansrätten — Naturvårdsverket")).toBeOnTheScreen();
  expect(screen.queryByText("[object Object]")).not.toBeOnTheScreen();

  await user.press(screen.getByText("SMHI — väderprognos"));

  expect(Linking.openURL).toHaveBeenCalledWith("https://www.smhi.se/");
});

it("names its sources at the foot of the page", async () => {
  await renderWithProviders(<GuideScreen />);

  expect(screen.getByText(/Källa: Naturvårdsverket/)).toBeOnTheScreen();
});
