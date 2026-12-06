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
import OwnTrailCard from "../own-trail-card";

const mockGetAchievements = jest.fn();
jest.mock("@/api/achievements", () => ({
  getAchievementSettings: () => Promise.resolve({ enabled: true, showSecret: false }),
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

const BADGES = [50, 100, 150, 250].map(milestone);

beforeEach(() => {
  jest.clearAllMocks();
  mockFocus = undefined;
});

it("shows the total, how far it is to the next milestone, and the mini trail", async () => {
  mockGetAchievements.mockResolvedValue({ achievements: BADGES, totalKm: 127 });
  await renderWithProviders(<OwnTrailCard />);
  await flushUntil(() => screen.queryByTestId("own-trail-mini"));

  expect(screen.getByTestId("own-trail-total")).toHaveTextContent("127 km");
  expect(screen.getByText("23 km till 150")).toBeTruthy();
});

it("says how far in metres under a kilometre", async () => {
  mockGetAchievements.mockResolvedValue({ achievements: BADGES, totalKm: 149.6 });
  await renderWithProviders(<OwnTrailCard />);
  await flushUntil(() => screen.queryByTestId("own-trail-mini"));

  expect(screen.getByText("400 m till 150")).toBeTruthy();
});

it("opens the achievements page", async () => {
  mockGetAchievements.mockResolvedValue({ achievements: BADGES, totalKm: 127 });
  await renderWithProviders(<OwnTrailCard />);
  await flushUntil(() => screen.queryByTestId("own-trail-mini"));

  await fireEvent.press(screen.getByLabelText("Öppna achievements"));

  expect(mockPush).toHaveBeenCalledWith("/(tabs)/(profile-stack)/achievements");
});

it("fetches the badges again when the profile is shown again", async () => {
  mockGetAchievements.mockResolvedValue({ achievements: BADGES, totalKm: 127 });
  await renderWithProviders(<OwnTrailCard />);
  await flushUntil(() => screen.queryByTestId("own-trail-mini"));
  mockGetAchievements.mockResolvedValue({ achievements: BADGES, totalKm: 133 });

  mockFocus?.();
  await flushUntil(() => screen.queryByText("17 km till 150"));

  expect(screen.getByTestId("own-trail-total")).toHaveTextContent("133 km");
});

it("still leads to the page when the badges cannot be read", async () => {
  mockGetAchievements.mockRejectedValue(new Error("nere"));
  await renderWithProviders(<OwnTrailCard />);
  await flushUntil(() => screen.queryByText("Achievements"));

  expect(screen.queryByTestId("own-trail-mini")).toBeNull();
  expect(screen.getByLabelText("Öppna achievements")).toBeTruthy();
});
