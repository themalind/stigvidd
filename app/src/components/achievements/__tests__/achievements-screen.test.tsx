// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { track } from "@/services/analytics";
import { drainTimers } from "@/test/flush";
import { Achievement } from "@/data/types";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent, waitFor, within } from "@testing-library/react-native";
import AchievementsScreen from "../achievements-screen";

const user = userEvent.setup();

const mockGetAchievements = jest.fn();
const mockSetEnabled = jest.fn();
jest.mock("@/api/achievements", () => ({
  getAchievementSettings: () => Promise.resolve({ enabled: true, showSecret: false }),
  getAchievements: (...args: unknown[]) => mockGetAchievements(...args),
  setAchievementsEnabled: (...args: unknown[]) => mockSetEnabled(...args),
}));

jest.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ isAuthenticated: true, logout: jest.fn() }),
}));

const mockBack = jest.fn();
const mockReplace = jest.fn();
let mockCanGoBack = true;
jest.mock("expo-router", () => ({
  router: {
    back: () => mockBack(),
    replace: (...args: unknown[]) => mockReplace(...args),
    canGoBack: () => mockCanGoBack,
  },
}));

jest.mock("@/components/layout/back-button", () => () => null);

const mockTrack = jest.mocked(track);
jest.mock("@/services/analytics");

function milestone(km: number): Achievement {
  return {
    key: `distance.total.${km}`,
    iconKey: "distance-total",
    secret: false,
    unlockedAt: null,
    kmTotalAtUnlock: null,
    backdated: false,
    progress: null,
    targetKm: km,
  };
}

async function show() {
  mockGetAchievements.mockResolvedValue({ achievements: [100, 150].map(milestone), totalKm: 127.4 });
  await renderWithProviders(<AchievementsScreen />);
  await screen.findByTestId("own-trail-full");
}

async function turnOff() {
  mockSetEnabled.mockResolvedValue({ enabled: false, showSecret: false });
  await user.press(screen.getByRole("button", { name: "Stäng av" }));
  await user.press(within(screen.getByTestId("achievements-off-dialog")).getByRole("button", { name: "Stäng av" }));
  await waitFor(() => expect(mockBack.mock.calls.length + mockReplace.mock.calls.length).toBeGreaterThan(0));
}

beforeEach(() => {
  mockCanGoBack = true;
});

it("shows the total and the full trail", async () => {
  await show();

  expect(screen.getByTestId("own-trail-total")).toHaveTextContent("127");
  expect(screen.getByText("km gått · 23 km till nästa")).toBeOnTheScreen();
});

it("counts the page as opened once, when there is something to show", async () => {
  await show();

  expect(mockTrack.mock.calls.filter(([event]) => event === "achievements.page_opened")).toEqual([
    ["achievements.page_opened", {}],
  ]);
});

it("counts no opening when the badges cannot be read", async () => {
  mockGetAchievements.mockRejectedValue(new Error("nere"));
  await renderWithProviders(<AchievementsScreen />);
  await screen.findByText("Försök igen");

  expect(mockTrack).not.toHaveBeenCalledWith("achievements.page_opened", {});
});

it("goes back to the profile once turned off", async () => {
  await show();

  await turnOff();

  expect(mockSetEnabled).toHaveBeenCalledWith(false);
  expect(mockBack).toHaveBeenCalledTimes(1);
});

it("keeps showing the trail while it goes back after turning off", async () => {
  await show();

  await turnOff();
  await drainTimers();

  expect(screen.getByTestId("own-trail-full")).toBeOnTheScreen();
});

it("opens the profile when there is nothing to go back to", async () => {
  mockCanGoBack = false;
  await show();

  await turnOff();

  expect(mockReplace).toHaveBeenCalledWith("/(tabs)/(profile-stack)/profile-page");
});

it("shows an error with a retry when the badges cannot be read", async () => {
  mockGetAchievements.mockRejectedValue(new Error("nere"));
  await renderWithProviders(<AchievementsScreen />);
  await screen.findByText("Försök igen");

  expect(screen.queryByTestId("own-trail-full")).not.toBeOnTheScreen();
});
