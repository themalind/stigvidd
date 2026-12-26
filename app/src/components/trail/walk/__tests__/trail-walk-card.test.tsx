// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { trailProgress } from "@/test/fixtures/achievement";
import TrailWalkCard from "@/components/trail/walk/trail-walk-card";
import { TrailProgress, WalkedTrail } from "@/data/types";
import { HikeInProgress } from "@/hooks/hike/useHikeInProgress";
import { RECORDER_ROUTE } from "@/hooks/hike/useOpenActiveRecording";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent } from "@testing-library/react-native";

const user = userEvent.setup();

const mockNavigate = jest.fn();
const mockOpenWalkedTrail = jest.fn();
let mockEnabled = true;
let mockProgress: TrailProgress | undefined;
let mockInProgress: HikeInProgress = null;

jest.mock("expo-router", () => ({
  router: { navigate: (...args: unknown[]) => mockNavigate(...args) },
}));

jest.mock("@/utils/navigation", () => ({
  guardedNavigate: (navigate: () => void) => navigate(),
}));

jest.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ isAuthenticated: true }),
}));

jest.mock("@/hooks/achievements/useTrailProgress", () => ({
  useTrailProgress: () => ({ enabled: mockEnabled, progressQuery: { data: mockProgress } }),
}));

jest.mock("@/hooks/hike/useHikeInProgress", () => ({
  useHikeInProgress: () => mockInProgress,
}));

jest.mock("@/hooks/hike/useOpenWalkedTrail", () => ({
  useOpenWalkedTrail: () => (trail: unknown) => {
    mockOpenWalkedTrail(trail);
    return Promise.resolve();
  },
}));

const TOARP = { identifier: "toarp", name: "Toarpsrundan" };

function progress(coveragePercent: number, timesCompleted = 0) {
  return trailProgress({ coveragePercent, timesCompleted });
}

function walking(trail?: WalkedTrail): HikeInProgress {
  return { status: "recording", distance: 500, trail, walk: [] };
}

function show() {
  return renderWithProviders(<TrailWalkCard trail={TOARP} stack="trails" />);
}

function button() {
  return screen.getByTestId("trail-walk-button");
}

beforeEach(() => {
  mockEnabled = true;
  mockProgress = progress(0);
  mockInProgress = null;
});

it("is not there with achievements off", async () => {
  mockEnabled = false;

  await show();

  expect(screen.queryByTestId("trail-walk-card")).not.toBeOnTheScreen();
});

it("waits for the progress before it shows", async () => {
  mockProgress = undefined;

  await show();

  expect(screen.queryByTestId("trail-walk-card")).not.toBeOnTheScreen();
});

it("invites a first walk, and opens this tab's follow screen", async () => {
  await show();
  expect(screen.getByText("Achievements")).toBeOnTheScreen();
  expect(screen.getByText(/turerna räknas till dina achievements/)).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Så funkar achievements" })).toBeOnTheScreen();

  await user.press(button());

  expect(mockNavigate).toHaveBeenCalledWith({
    pathname: "/(tabs)/trails/follow/[identifier]",
    params: { identifier: "toarp" },
  });
});

it("shows a started lap, rounded down, and offers to go on", async () => {
  mockProgress = progress(99.6);

  await show();

  expect(screen.getByText("99 %")).toBeOnTheScreen();
  expect(screen.getByText("Du har gått 99 % av leden.")).toBeOnTheScreen();
  expect(button()).toHaveTextContent("Fortsätt gå leden");
});

it("counts the finished laps and offers another", async () => {
  mockProgress = progress(0, 2);

  await show();

  expect(screen.getByText("Du har gått leden 2 gånger.")).toBeOnTheScreen();
  expect(button()).toHaveTextContent("Gå leden igen");
});

it("leads to the walk under way on this trail", async () => {
  const walked: WalkedTrail = { identifier: "toarp", name: "Toarpsrundan", stack: "home" };
  mockInProgress = walking(walked);
  mockProgress = progress(40);

  await show();
  expect(screen.getByText("Du går leden just nu.")).toBeOnTheScreen();
  await user.press(button());

  expect(mockOpenWalkedTrail).toHaveBeenCalledWith(walked);
  expect(mockNavigate).not.toHaveBeenCalled();
});

it("will not start over a walk of another trail, and leads to that one instead", async () => {
  const other: WalkedTrail = { identifier: "rya", name: "Rya åsar", stack: "map" };
  mockInProgress = walking(other);

  await show();
  await user.press(button());

  expect(screen.getByText("Du går redan Rya åsar")).toBeOnTheScreen();
  expect(mockNavigate).not.toHaveBeenCalled();

  await user.press(screen.getByText("Till leden"));
  expect(mockOpenWalkedTrail).toHaveBeenCalledWith(other);
});

it("will not start over a plain recording, and leads to the recorder instead", async () => {
  mockInProgress = walking();

  await show();
  await user.press(button());

  expect(screen.getByText("Du spelar in en tur just nu")).toBeOnTheScreen();
  expect(mockNavigate).not.toHaveBeenCalled();

  await user.press(screen.getByText("Till inspelningen"));
  expect(mockNavigate).toHaveBeenCalledWith(RECORDER_ROUTE, { withAnchor: true });
});
