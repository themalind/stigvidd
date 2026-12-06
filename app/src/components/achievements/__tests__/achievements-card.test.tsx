// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { snackbarAtom } from "@/atoms/snackbar-atoms";
import { flushUntil, settle } from "@/test/flush";
import { renderWithProviders } from "@/test/render";
import { fireEvent, screen } from "@testing-library/react-native";
import AchievementsCard from "../achievements-card";

const mockGetSettings = jest.fn();
const mockSetEnabled = jest.fn();
const mockGetAchievements = jest.fn();
jest.mock("@/api/achievements", () => ({
  getAchievementSettings: (...args: unknown[]) => mockGetSettings(...args),
  setAchievementsEnabled: (...args: unknown[]) => mockSetEnabled(...args),
  getAchievements: (...args: unknown[]) => mockGetAchievements(...args),
}));

jest.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ isAuthenticated: true }),
}));

jest.mock("expo-router", () => ({
  useFocusEffect: (callback: () => void) =>
    jest.requireActual<typeof import("react")>("react").useEffect(callback, [callback]),
  router: { push: jest.fn() },
}));

async function show(enabled: boolean) {
  mockGetSettings.mockResolvedValue({ enabled, showSecret: false });
  const rendered = await renderWithProviders(<AchievementsCard />);
  await flushUntil(() => screen.queryByTestId(enabled ? "own-trail-card" : "achievements-card"));
  return rendered;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGetAchievements.mockResolvedValue({ achievements: [], totalKm: 0 });
});

it("invites to turn on, and says the saved walks count straight away", async () => {
  await show(false);

  expect(screen.getByText("Samla achievements")).toBeTruthy();
  expect(screen.getByText(/Dina sparade promenader räknas direkt\./)).toBeTruthy();
  expect(screen.getByTestId("achievements-turn-on")).toBeTruthy();
  expect(mockGetAchievements).not.toHaveBeenCalled();
});

it("turns on, and then shows the trail card", async () => {
  mockSetEnabled.mockResolvedValue({ enabled: true, showSecret: false });
  await show(false);
  mockGetSettings.mockResolvedValue({ enabled: true, showSecret: false });

  await fireEvent.press(screen.getByTestId("achievements-turn-on"));
  await flushUntil(() => screen.queryByTestId("own-trail-card"));

  expect(mockSetEnabled).toHaveBeenCalledWith(true);
  expect(screen.queryByTestId("achievements-card")).toBeNull();
});

it("says so when turning on fails, and stays off", async () => {
  mockSetEnabled.mockRejectedValue(new Error("nere"));
  const { store } = await show(false);

  await fireEvent.press(screen.getByTestId("achievements-turn-on"));
  await settle();

  expect(store.get(snackbarAtom)).toMatchObject({ visible: true, type: "error" });
  expect(screen.getByTestId("achievements-turn-on")).toBeTruthy();
});

it("shows the trail card while on, without the invitation", async () => {
  await show(true);

  expect(screen.getByTestId("own-trail-card")).toBeTruthy();
  expect(screen.queryByTestId("achievements-turn-on")).toBeNull();
});

it("shows nothing until the settings are known", async () => {
  mockGetSettings.mockReturnValue(new Promise(() => {}));
  await renderWithProviders(<AchievementsCard />);
  await settle();

  expect(screen.queryByTestId("achievements-card")).toBeNull();
  expect(screen.queryByTestId("own-trail-card")).toBeNull();
});
