// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { getHikeByIdentifier } from "@/api/hikes";
import HikeFollowScreen from "@/components/map/hike-follow-screen";
import { HikeInProgress } from "@/hooks/hike/useHikeInProgress";
import { hike } from "@/test/fixtures/hike";
import { drainTimers } from "@/test/flush";
import { renderWithProviders } from "@/test/render";

const mockWalkFollow = jest.fn();
const mockMap = jest.fn();
let mockParams: Record<string, string>;
let mockInProgress: HikeInProgress;
let mockFocused: boolean;

jest.mock("@/api/hikes");

jest.mock("expo-router", () => ({
  useIsFocused: () => mockFocused,
  useLocalSearchParams: () => mockParams,
  router: { setParams: jest.fn() },
}));

jest.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ isAuthenticated: true }),
}));

jest.mock("@/hooks/achievements/useAchievementsEnabled", () => ({
  useAchievementsEnabled: () => true,
}));

jest.mock("@/hooks/hike/useHikeInProgress", () => ({
  useHikeInProgress: () => mockInProgress,
}));

jest.mock("@/components/trail/walk/trail-walk-follow", () => ({
  __esModule: true,
  default: (props: unknown) => {
    mockWalkFollow(props);
    return null;
  },
}));

jest.mock("@/components/map/route-follow-view", () => ({
  __esModule: true,
  default: (props: unknown) => {
    mockMap(props);
    return null;
  },
}));

const WALKED = { identifier: "hike-1", name: "Kvällspromenad", isSharedHike: true, stack: "profile" as const };

async function show() {
  await renderWithProviders(<HikeFollowScreen stack="profile" />);
  await drainTimers();
}

beforeEach(() => {
  mockParams = { identifier: "hike-1", name: "Kvällspromenad" };
  mockInProgress = null;
  mockFocused = true;
  jest.mocked(getHikeByIdentifier).mockResolvedValue(hike());
});

it("is only a map for one's own hike", async () => {
  await show();

  expect(mockMap).toHaveBeenCalled();
  expect(mockWalkFollow).not.toHaveBeenCalled();
});

it("lets a shared hike be walked, and starts it by itself from the walk button", async () => {
  mockParams = { ...mockParams, shared: "1", start: "1" };

  await show();

  expect(mockWalkFollow).toHaveBeenLastCalledWith(
    expect.objectContaining({ trail: WALKED, onAutoStart: expect.any(Function) }),
  );
});

it("starts nothing when a shared hike's map is opened to be looked at", async () => {
  mockParams = { ...mockParams, shared: "1" };

  await show();

  expect(mockWalkFollow).toHaveBeenLastCalledWith(expect.objectContaining({ trail: WALKED, onAutoStart: undefined }));
});

it("waits to start while another screen is in view", async () => {
  mockParams = { ...mockParams, shared: "1", start: "1" };
  mockFocused = false;

  await show();

  expect(mockWalkFollow).toHaveBeenLastCalledWith(expect.objectContaining({ trail: WALKED, onAutoStart: undefined }));
});
