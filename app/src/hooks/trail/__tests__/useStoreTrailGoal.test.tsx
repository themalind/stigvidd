// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { getAchievementSettings, getTrailProgress } from "@/api/achievements";
import { getCoordinatesByTrailIdentifier } from "@/api/trails";
import { useStoreTrailGoal } from "@/hooks/trail/useStoreTrailGoal";
import { logger } from "@/services/logger";
import { saveTrailGoal } from "@/services/trail-goal";
import { trailProgress } from "@/test/fixtures/achievement";
import { north } from "@/test/fixtures/trail";
import { drainTimers } from "@/test/flush";
import { renderHookWithProviders } from "@/test/render";
import { waitFor } from "@testing-library/react-native";

const mockGetCoordinates = jest.mocked(getCoordinatesByTrailIdentifier);
const mockGetProgress = jest.mocked(getTrailProgress);
const mockSaveGoal = jest.mocked(saveTrailGoal);

jest.mock("@/api/trails");
jest.mock("@/api/achievements");
jest.mock("@/services/trail-goal");

jest.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ isAuthenticated: true }),
}));

const TRAIL = north(0, 0.01);
const FIRST_HALF = north(0, 0.005);

function walk(trailIdentifier: string | undefined) {
  return renderHookWithProviders((identifier: string | undefined) => useStoreTrailGoal(identifier), {
    initialProps: trailIdentifier,
  });
}

beforeEach(() => {
  mockSaveGoal.mockResolvedValue(undefined);
  mockGetCoordinates.mockResolvedValue({ coordinates: JSON.stringify(TRAIL) });
  jest.mocked(getAchievementSettings).mockResolvedValue({ enabled: true });
  mockGetProgress.mockResolvedValue(trailProgress({ coveredParts: [FIRST_HALF] }));
});

it("stores the walked trail and what is covered, once for the whole walk", async () => {
  const { rerender } = await walk("rya");
  await waitFor(() => expect(mockSaveGoal).toHaveBeenCalled());

  await rerender("rya");
  await drainTimers();

  expect(mockSaveGoal).toHaveBeenCalledTimes(1);
  expect(mockSaveGoal).toHaveBeenCalledWith({ trailIdentifier: "rya", path: TRAIL, coveredParts: [FIRST_HALF] });
});

it("asks for nothing and stores nothing while no trail is walked", async () => {
  await walk(undefined);
  await drainTimers();

  expect(mockGetCoordinates).not.toHaveBeenCalled();
  expect(mockGetProgress).not.toHaveBeenCalled();
  expect(mockSaveGoal).not.toHaveBeenCalled();
});

it("logs a trail it could not store", async () => {
  const warn = jest.spyOn(logger, "warn").mockImplementation(() => {});
  mockSaveGoal.mockRejectedValue(new Error("disk full"));

  await walk("rya");

  await waitFor(() =>
    expect(warn).toHaveBeenCalledWith("Storing the walked trail's goal failed", { errorMessage: "Error: disk full" }),
  );
});
