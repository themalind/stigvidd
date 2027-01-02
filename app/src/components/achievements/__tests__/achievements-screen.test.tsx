// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { Achievement } from "@/data/types";
import { track } from "@/services/analytics";
import { drainTimers } from "@/test/flush";
import { achievements, hiddenSecret, locked, milestone, titled, unlocked } from "@/test/fixtures/achievement";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent, waitFor, within } from "@testing-library/react-native";
import AchievementsScreen from "../achievements-screen";

const user = userEvent.setup();

const mockGetAchievements = jest.fn();
const mockSetEnabled = jest.fn();
jest.mock("@/api/achievements", () => ({
  getAchievementSettings: () => Promise.resolve({ enabled: true }),
  getAchievements: (...args: unknown[]) => mockGetAchievements(...args),
  setAchievementsEnabled: (...args: unknown[]) => mockSetEnabled(...args),
}));

jest.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ isAuthenticated: true, logout: jest.fn() }),
}));

const mockPush = jest.fn();
const mockBack = jest.fn();
const mockReplace = jest.fn();
let mockCanGoBack = true;
jest.mock("expo-router", () => ({
  router: {
    push: (...args: unknown[]) => mockPush(...args),
    back: () => mockBack(),
    replace: (...args: unknown[]) => mockReplace(...args),
    canGoBack: () => mockCanGoBack,
  },
}));

jest.mock("@/components/layout/back-button", () => () => null);

const mockTrack = jest.mocked(track);
jest.mock("@/services/analytics");

async function show(more: Achievement[] = []) {
  mockGetAchievements.mockResolvedValue(
    achievements({
      achievements: [
        ...[100, 150].map(milestone),
        unlocked("hikes.count.5", "hikes-count"),
        locked("weeks.4", "weeks", 3, 4),
        hiddenSecret("time.night", "time-night"),
        ...more,
      ],
      totalKm: 127.4,
    }),
  );
  await renderWithProviders(<AchievementsScreen />);
  await screen.findByTestId("own-trail-full");
}

async function turnOff() {
  mockSetEnabled.mockResolvedValue({ enabled: false });
  await user.press(screen.getByRole("button", { name: "Stäng av" }));
  await user.press(within(screen.getByTestId("achievements-off-dialog")).getByRole("button", { name: "Stäng av" }));
  await waitFor(() => expect(mockBack.mock.calls.length + mockReplace.mock.calls.length).toBeGreaterThan(0));
}

beforeEach(() => {
  mockCanGoBack = true;
});

it("lets the user choose a title", async () => {
  await show([titled("time.night", "time-night")]);

  expect(await screen.findByTestId("title-button")).toBeOnTheScreen();
});

it("keeps the title while the page slides out after turning off", async () => {
  await show([titled("time.night", "time-night")]);

  await turnOff();

  expect(screen.getByTestId("title-button")).toBeOnTheScreen();
});

it("shows the total and the full trail", async () => {
  await show();

  expect(screen.getByTestId("own-trail-total")).toHaveTextContent("127,4");
  expect(screen.getByText("km gått · 22,6 km till nästa")).toBeOnTheScreen();
});

it("shows a few badges, how many are done, and the way to them all", async () => {
  await show();

  const preview = within(screen.getByTestId("badge-preview"));
  expect(preview.getByRole("button", { name: "5 turer, klart" })).toBeOnTheScreen();
  expect(preview.getByRole("button", { name: "Veckovandraren 4, 3 av 4" })).toBeOnTheScreen();
  expect(preview.queryByText("Hemligt märke")).not.toBeOnTheScreen();
  expect(preview.getByText("1 av 5 klara")).toBeOnTheScreen();

  await user.press(preview.getByRole("link", { name: "Se alla märken" }));
  expect(mockPush).toHaveBeenCalledWith("/(tabs)/(profile-stack)/all-badges");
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

it("explains how achievements work from the header", async () => {
  await show();

  await user.press(within(screen.getByTestId("screen-header")).getByRole("button", { name: "Så funkar achievements" }));

  expect(screen.getByTestId("achievements-info")).toBeOnTheScreen();
});
