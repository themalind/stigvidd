// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { Achievement } from "@/data/types";
import { flushUntil } from "@/test/flush";
import { renderWithProviders } from "@/test/render";
import { fireEvent, screen } from "@testing-library/react-native";
import AchievementsScreen from "../achievements-screen";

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
  await flushUntil(() => screen.queryByTestId("own-trail-full"));
}

async function turnOff() {
  mockSetEnabled.mockResolvedValue({ enabled: false, showSecret: false });
  await fireEvent.press(screen.getByTestId("achievements-turn-off"));
  await fireEvent.press(screen.getByTestId("achievements-off-dialog-turn-off"));
  await flushUntil(() => mockBack.mock.calls.length + mockReplace.mock.calls.length > 0);
}

beforeEach(() => {
  jest.clearAllMocks();
  mockCanGoBack = true;
});

it("shows the total and the full trail", async () => {
  await show();

  expect(screen.getByTestId("own-trail-total")).toHaveTextContent("127");
  expect(screen.getByText("km gått · 23 km till nästa")).toBeTruthy();
});

it("goes back to the profile once turned off", async () => {
  await show();

  await turnOff();

  expect(mockSetEnabled).toHaveBeenCalledWith(false);
  expect(mockBack).toHaveBeenCalledTimes(1);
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
  await flushUntil(() => screen.queryByText("Försök igen"));

  expect(screen.queryByTestId("own-trail-full")).toBeNull();
});
