// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { trailProgress } from "@/test/fixtures/achievement";
import { refetchToEnd } from "@/test/refetch";
import { getSharedHikeProgress, getTrailProgress } from "@/api/achievements";
import { TrailProgress } from "@/data/types";
import { REFETCH_ATTEMPTS } from "@/hooks/achievements/refetch-until-changed";
import { refetchTrailProgressAfterSave, trailProgressQueryOptions } from "@/hooks/achievements/useTrailProgress";
import { logger } from "@/services/logger";
import { QueryClient } from "@tanstack/react-query";

const RYA = { identifier: "rya" };

const mockGetProgress = jest.mocked(getTrailProgress);

jest.mock("@/api/achievements");

function progress(coveragePercent: number, timesCompleted = 0) {
  return trailProgress({ coveragePercent, timesCompleted });
}

let queryClient: QueryClient;

function seed(data: TrailProgress) {
  queryClient.setQueryData(trailProgressQueryOptions(RYA).queryKey, data);
}

function refetchProgress() {
  return refetchToEnd(() => refetchTrailProgressAfterSave(queryClient, RYA));
}

beforeEach(() => {
  jest.useFakeTimers();
  queryClient = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity, retry: false } } });
});

afterEach(() => {
  queryClient.clear();
});

it("fetches until the server has added the saved walk", async () => {
  seed(progress(40));
  mockGetProgress
    .mockResolvedValueOnce(progress(40))
    .mockResolvedValueOnce(progress(40))
    .mockResolvedValue(progress(72));

  await refetchProgress();

  expect(mockGetProgress).toHaveBeenCalledTimes(3);
  expect(queryClient.getQueryData(trailProgressQueryOptions(RYA).queryKey)).toEqual(progress(72));
});

it("sees a finished lap, which starts the next one at zero", async () => {
  seed(progress(85));
  mockGetProgress.mockResolvedValue(progress(0, 1));

  await refetchProgress();

  expect(mockGetProgress).toHaveBeenCalledTimes(1);
});

it("gives up after a few seconds when the walk added nothing new", async () => {
  seed(progress(40));
  mockGetProgress.mockResolvedValue(progress(40));

  await refetchProgress();

  expect(mockGetProgress).toHaveBeenCalledTimes(REFETCH_ATTEMPTS);
});

it("fetches to the end when nothing was known before, since the first answer may be from before the walk", async () => {
  mockGetProgress.mockResolvedValueOnce(progress(0)).mockResolvedValue(progress(10));

  await refetchProgress();

  expect(mockGetProgress).toHaveBeenCalledTimes(REFETCH_ATTEMPTS);
  expect(queryClient.getQueryData(trailProgressQueryOptions(RYA).queryKey)).toEqual(progress(10));
});

it("marks the other trails' progress as old, since the walk may have followed them", async () => {
  seed(progress(40));
  const other = trailProgressQueryOptions({ identifier: "red" }).queryKey;
  queryClient.setQueryData(other, progress(0));
  mockGetProgress.mockResolvedValue(progress(72));

  await refetchProgress();

  expect(queryClient.getQueryState(other)?.isInvalidated).toBe(true);
});

it("logs a failed fetch instead of throwing", async () => {
  seed(progress(40));
  mockGetProgress.mockRejectedValue(new Error("offline"));
  const warn = jest.spyOn(logger, "warn").mockImplementation(() => undefined);

  await refetchProgress();

  expect(warn).toHaveBeenCalledWith("Refetching trail progress failed", {
    errorMessage: "Error: offline",
  });
});

it("reads a shared hike's progress from its own endpoint", async () => {
  jest.mocked(getSharedHikeProgress).mockResolvedValue(progress(55));

  const read = await queryClient.query(trailProgressQueryOptions({ identifier: "hike-1", isSharedHike: true }));

  expect(read).toEqual(progress(55));
  expect(getSharedHikeProgress).toHaveBeenCalledWith("hike-1");
  expect(mockGetProgress).not.toHaveBeenCalled();
});
