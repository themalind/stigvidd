// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { position } from "@/test/location";
import { getCurrentPositionAsync, getLastKnownPositionAsync } from "expo-location";
import { POSITION_TIMEOUT_MS, readCurrentPosition } from "../current-position";
import { TimeoutError } from "../with-timeout";

jest.mock("expo-location");
const mockLastKnown = jest.mocked(getLastKnownPositionAsync);
const mockCurrentPosition = jest.mocked(getCurrentPositionAsync);

const LAST = position(57.72, 12.94);
const NEW = position(57.73, 12.95);

afterEach(() => {
  jest.useRealTimers();
});

it("uses a recent, good fix without asking for a new one", async () => {
  mockLastKnown.mockResolvedValue(LAST);

  await expect(readCurrentPosition()).resolves.toBe(LAST);

  expect(mockLastKnown).toHaveBeenCalledWith({ maxAge: 30000, requiredAccuracy: 100 });
  expect(mockCurrentPosition).not.toHaveBeenCalled();
});

it("asks for a new fix when there is no recent one", async () => {
  mockLastKnown.mockResolvedValue(null);
  mockCurrentPosition.mockResolvedValue(NEW);

  await expect(readCurrentPosition()).resolves.toBe(NEW);
});

it("gives up when no fix comes", async () => {
  jest.useFakeTimers();
  mockLastKnown.mockResolvedValue(null);
  mockCurrentPosition.mockReturnValue(new Promise(() => undefined));

  const outcome = readCurrentPosition().catch((error: unknown) => error);
  await jest.advanceTimersByTimeAsync(POSITION_TIMEOUT_MS);

  expect(await outcome).toBeInstanceOf(TimeoutError);
});
