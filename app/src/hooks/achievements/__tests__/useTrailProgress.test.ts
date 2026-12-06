// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { TrailProgress } from "@/data/types";
import {
  refetchTrailProgressAfterSave,
  TRAIL_PROGRESS_REFETCH_ATTEMPTS,
  TRAIL_PROGRESS_REFETCH_DELAY_MS,
  trailProgressQueryOptions,
} from "@/hooks/achievements/useTrailProgress";
import { logger } from "@/services/logger";
import { QueryClient } from "@tanstack/react-query";

const mockGetProgress = jest.fn();

jest.mock("@/api/achievements", () => ({
  getTrailProgress: (...args: unknown[]) => mockGetProgress(...args),
}));

function progress(coveragePercent: number, timesCompleted = 0): TrailProgress {
  return { coveragePercent, timesCompleted, coveredParts: [] };
}

let queryClient: QueryClient;

function seed(data: TrailProgress) {
  queryClient.setQueryData(trailProgressQueryOptions("rya").queryKey, data);
}

async function refetchToEnd() {
  const done = refetchTrailProgressAfterSave(queryClient, "rya");
  await jest.advanceTimersByTimeAsync(TRAIL_PROGRESS_REFETCH_ATTEMPTS * TRAIL_PROGRESS_REFETCH_DELAY_MS);
  await done;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
});

afterEach(() => {
  queryClient.clear();
  jest.useRealTimers();
  jest.restoreAllMocks();
});

it("fetches until the server has added the saved walk", async () => {
  seed(progress(40));
  mockGetProgress
    .mockResolvedValueOnce(progress(40))
    .mockResolvedValueOnce(progress(40))
    .mockResolvedValue(progress(72));

  await refetchToEnd();

  expect(mockGetProgress).toHaveBeenCalledTimes(3);
  expect(queryClient.getQueryData(trailProgressQueryOptions("rya").queryKey)).toEqual(progress(72));
});

it("sees a finished lap, which starts the next one at zero", async () => {
  seed(progress(85));
  mockGetProgress.mockResolvedValue(progress(0, 1));

  await refetchToEnd();

  expect(mockGetProgress).toHaveBeenCalledTimes(1);
});

it("gives up after a few seconds when the walk added nothing new", async () => {
  seed(progress(40));
  mockGetProgress.mockResolvedValue(progress(40));

  await refetchToEnd();

  expect(mockGetProgress).toHaveBeenCalledTimes(TRAIL_PROGRESS_REFETCH_ATTEMPTS);
});

it("fetches once when nothing was shown before", async () => {
  mockGetProgress.mockResolvedValue(progress(10));

  await refetchToEnd();

  expect(mockGetProgress).toHaveBeenCalledTimes(1);
});

it("logs a failed fetch instead of throwing", async () => {
  seed(progress(40));
  mockGetProgress.mockRejectedValue(new Error("offline"));
  const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);

  await refetchToEnd();

  expect(warn).toHaveBeenCalledWith("Refetching trail progress after a save failed", {
    errorMessage: "Error: offline",
  });
});
