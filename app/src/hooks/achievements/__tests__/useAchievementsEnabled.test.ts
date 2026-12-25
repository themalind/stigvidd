// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { getAchievementSettings } from "@/api/achievements";
import { useAchievementsEnabled } from "@/hooks/achievements/useAchievementsEnabled";
import { drainTimers } from "@/test/flush";
import { renderHookWithProviders } from "@/test/render";
import { waitFor } from "@testing-library/react-native";

const mockGetSettings = jest.mocked(getAchievementSettings);
let mockSignedIn = true;

jest.mock("@/api/achievements");

jest.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ isAuthenticated: mockSignedIn }),
}));

beforeEach(() => {
  mockSignedIn = true;
});

it("is true once the settings say on", async () => {
  mockGetSettings.mockResolvedValue({ enabled: true, showSecret: false });

  const { result } = await renderHookWithProviders(() => useAchievementsEnabled());

  await waitFor(() => expect(result.current).toBe(true));
});

it("is false when the settings say off", async () => {
  mockGetSettings.mockResolvedValue({ enabled: false, showSecret: false });

  const { result } = await renderHookWithProviders(() => useAchievementsEnabled());
  await drainTimers();

  expect(mockGetSettings).toHaveBeenCalled();
  expect(result.current).toBe(false);
});

it("asks nothing for a signed-out user", async () => {
  mockSignedIn = false;

  const { result } = await renderHookWithProviders(() => useAchievementsEnabled());
  await drainTimers();

  expect(mockGetSettings).not.toHaveBeenCalled();
  expect(result.current).toBe(false);
});
