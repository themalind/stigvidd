// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { milestone } from "@/test/fixtures/achievement";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent, waitFor } from "@testing-library/react-native";
import OwnTrailCard from "../own-trail-card";

const user = userEvent.setup();

const mockGetSettings = jest.fn();
const mockGetAchievements = jest.fn();
jest.mock("@/api/achievements", () => ({
  getAchievementSettings: () => mockGetSettings(),
  getAchievements: (...args: unknown[]) => mockGetAchievements(...args),
}));

jest.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ isAuthenticated: true }),
}));

const mockPush = jest.fn();
let mockFocus: (() => void) | undefined;
jest.mock("expo-router", () => ({
  useFocusEffect: (callback: () => void) => {
    mockFocus = callback;
  },
  router: { push: (...args: unknown[]) => mockPush(...args) },
}));

const BADGES = [50, 100, 150, 250].map(milestone);

beforeEach(() => {
  mockFocus = undefined;
  mockGetSettings.mockResolvedValue({ enabled: true });
});

it("shows the total, how far it is to the next milestone, and the mini trail", async () => {
  mockGetAchievements.mockResolvedValue({ achievements: BADGES, totalKm: 127 });
  await renderWithProviders(<OwnTrailCard />);
  await screen.findByTestId("own-trail-mini");

  expect(screen.getByTestId("own-trail-total")).toHaveTextContent("127 km");
  expect(screen.getByText("23 km till 150")).toBeOnTheScreen();
});

it("has the total and the distance left add up to the milestone", async () => {
  mockGetAchievements.mockResolvedValue({ achievements: [1, 5].map(milestone), totalKm: 2.96 });
  await renderWithProviders(<OwnTrailCard />);
  await screen.findByTestId("own-trail-mini");

  expect(screen.getByTestId("own-trail-total")).toHaveTextContent("2,9 km");
  expect(screen.getByText("2,1 km till 5")).toBeOnTheScreen();
});

it.each([
  [4.996, "4,99 km", "10 m till 5"],
  [149.6, "149,6 km", "400 m till 150"],
  [0.09, "0,09 km", "910 m till 1"],
])("counts to 10 m on the last kilometre, at %d km", async (totalKm, total, left) => {
  mockGetAchievements.mockResolvedValue({ achievements: [1, 5, 150].map(milestone), totalKm });
  await renderWithProviders(<OwnTrailCard />);
  await screen.findByTestId("own-trail-mini");

  expect(screen.getByTestId("own-trail-total")).toHaveTextContent(total);
  expect(screen.getByText(left)).toBeOnTheScreen();
});

it("opens the achievements page", async () => {
  mockGetAchievements.mockResolvedValue({ achievements: BADGES, totalKm: 127 });
  await renderWithProviders(<OwnTrailCard />);
  await screen.findByTestId("own-trail-mini");

  await user.press(screen.getByLabelText("Öppna achievements"));

  expect(mockPush).toHaveBeenCalledWith("/(tabs)/(profile-stack)/achievements");
});

it("fetches the badges again when the profile is shown again", async () => {
  mockGetAchievements.mockResolvedValue({ achievements: BADGES, totalKm: 127 });
  await renderWithProviders(<OwnTrailCard />);
  await screen.findByTestId("own-trail-mini");
  mockGetAchievements.mockResolvedValue({ achievements: BADGES, totalKm: 133 });

  mockFocus?.();
  await screen.findByText("17 km till 150");

  expect(screen.getByTestId("own-trail-total")).toHaveTextContent("133 km");
});

it("fetches the settings again when the profile is shown again, for a title chosen meanwhile", async () => {
  mockGetAchievements.mockResolvedValue({ achievements: BADGES, totalKm: 127 });
  const { queryClient } = await renderWithProviders(<OwnTrailCard />);
  await screen.findByTestId("own-trail-mini");
  mockGetSettings.mockResolvedValue({ enabled: true, selectedTitleKey: "time.night" });

  mockFocus?.();

  await waitFor(() =>
    expect(queryClient.getQueryData(["achievements", "settings"])).toMatchObject({ selectedTitleKey: "time.night" }),
  );
});

it("still leads to the page when the badges cannot be read", async () => {
  mockGetAchievements.mockRejectedValue(new Error("nere"));
  await renderWithProviders(<OwnTrailCard />);
  await screen.findByText("Achievements");

  expect(screen.queryByTestId("own-trail-mini")).not.toBeOnTheScreen();
  expect(screen.getByLabelText("Öppna achievements")).toBeOnTheScreen();
});
