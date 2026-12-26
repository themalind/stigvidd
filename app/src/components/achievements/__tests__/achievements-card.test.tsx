// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { getAchievementSettings, getAchievements, setAchievementsEnabled } from "@/api/achievements";
import { snackbarAtom } from "@/atoms/snackbar-atoms";
import { achievements } from "@/test/fixtures/achievement";
import { settle } from "@/test/flush";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent } from "@testing-library/react-native";
import AchievementsCard from "../achievements-card";

const user = userEvent.setup();

const mockGetSettings = jest.mocked(getAchievementSettings);
const mockSetEnabled = jest.mocked(setAchievementsEnabled);
const mockGetAchievements = jest.mocked(getAchievements);
jest.mock("@/api/achievements");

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
  await screen.findByTestId(enabled ? "own-trail-card" : "achievements-card");
  return rendered;
}

beforeEach(() => {
  mockGetAchievements.mockResolvedValue(achievements());
});

it("invites to turn on, and says the saved walks count straight away", async () => {
  await show(false);

  expect(screen.getByText("Samla achievements")).toBeOnTheScreen();
  expect(screen.getByText(/Dina sparade promenader räknas direkt\./)).toBeOnTheScreen();
  expect(screen.getByTestId("achievements-turn-on")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Så funkar achievements" })).toBeOnTheScreen();
  expect(mockGetAchievements).not.toHaveBeenCalled();
});

it("turns on, and then shows the trail card", async () => {
  mockSetEnabled.mockResolvedValue({ enabled: true, showSecret: false });
  await show(false);
  mockGetSettings.mockResolvedValue({ enabled: true, showSecret: false });

  await user.press(screen.getByRole("button", { name: "Slå på" }));
  await screen.findByTestId("own-trail-card");

  expect(mockSetEnabled).toHaveBeenCalledWith(true);
  expect(screen.queryByTestId("achievements-card")).not.toBeOnTheScreen();
});

it("says so when turning on fails, and stays off", async () => {
  mockSetEnabled.mockRejectedValue(new Error("nere"));
  const { store } = await show(false);

  await user.press(screen.getByRole("button", { name: "Slå på" }));

  expect(store.get(snackbarAtom)).toMatchObject({ visible: true, type: "error" });
  expect(screen.getByTestId("achievements-turn-on")).toBeOnTheScreen();
});

it("shows the trail card while on, without the invitation", async () => {
  await show(true);

  expect(screen.getByTestId("own-trail-card")).toBeOnTheScreen();
  expect(screen.queryByTestId("achievements-turn-on")).not.toBeOnTheScreen();
});

it("shows nothing until the settings are known", async () => {
  mockGetSettings.mockReturnValue(new Promise(() => {}));
  await renderWithProviders(<AchievementsCard />);
  await settle();

  expect(screen.queryByTestId("achievements-card")).not.toBeOnTheScreen();
  expect(screen.queryByTestId("own-trail-card")).not.toBeOnTheScreen();
});
