// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { RYA } from "@/test/fixtures/trail";
import TrailWalkBar from "@/components/hike/trail-walk-bar";
import { AppDarkTheme } from "@/constants/theme";
import { HikeStatus } from "@/hooks/hike/useHikeInProgress";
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

function show(status: HikeStatus = "recording") {
  return renderWithProviders(<TrailWalkBar trail={RYA} status={status} distance={2412} walk={[]} />, {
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

it.each([
  { status: "paused" as const, text: "Pausad · Rya åsar" },
  { status: "ended" as const, text: "Framme · Rya åsar" },
])("says when the walk is $status", async ({ status, text }) => {
  await show(status);

  expect(screen.getByText(text)).toBeOnTheScreen();
});

it("leaves the percent out at the trail's end", async () => {
  await show("ended");

  expect(screen.queryByText(/%/)).not.toBeOnTheScreen();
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
