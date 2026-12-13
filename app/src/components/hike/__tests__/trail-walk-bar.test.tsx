// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import TrailWalkBar from "@/components/hike/trail-walk-bar";
import { AppDarkTheme } from "@/constants/theme";
import { WalkedTrail } from "@/data/types";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent } from "@testing-library/react-native";

const user = userEvent.setup();

const mockOpenWalkedTrail = jest.fn();
let mockPercent: number | null = 42.9;

jest.mock("@/hooks/hike/useOpenWalkedTrail", () => ({
  useOpenWalkedTrail: () => (trail: unknown) => {
    mockOpenWalkedTrail(trail);
    return Promise.resolve();
  },
}));

jest.mock("@/hooks/trail/useTrailWalkCoverage", () => ({
  useTrailWalkCoverage: () => (mockPercent === null ? null : { percent: mockPercent }),
}));

const RYA: WalkedTrail = { identifier: "rya", name: "Rya åsar", stack: "map" };

function show(recording = true) {
  return renderWithProviders(<TrailWalkBar trail={RYA} recording={recording} distance={2412} walk={[]} />, {
    theme: AppDarkTheme,
  });
}

beforeEach(() => {
  mockPercent = 42.9;
});

it("names the trail, the distance and the part covered, rounded down", async () => {
  await show();

  expect(screen.getByText("Rya åsar")).toBeOnTheScreen();
  expect(screen.getByText("2.41 km")).toBeOnTheScreen();
  expect(screen.getByText("42 %")).toBeOnTheScreen();
});

it("says when the walk is paused", async () => {
  await show(false);

  expect(screen.getByText("Pausad · Rya åsar")).toBeOnTheScreen();
});

it("leaves the percent out until the trail is measured", async () => {
  mockPercent = null;

  await show();

  expect(screen.queryByText(/%/)).not.toBeOnTheScreen();
});

it("opens the walked trail, and says so to screen readers", async () => {
  await show();
  const bar = screen.getByTestId("trail-walk-bar");

  expect(bar).toHaveProp("accessibilityLabel", "Öppna Gå leden på Rya åsar");
  await user.press(bar);

  expect(mockOpenWalkedTrail).toHaveBeenCalledWith(RYA);
});

it("takes the theme's container colours", async () => {
  await show();

  expect(screen.getByTestId("trail-walk-bar")).toHaveStyle({
    backgroundColor: AppDarkTheme.colors.primaryContainer,
  });
  expect(screen.getByText("Rya åsar")).toHaveStyle({ color: AppDarkTheme.colors.onPrimaryContainer });
});
