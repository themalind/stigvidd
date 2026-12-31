// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { trackAppState } from "@/test/app-state";
import { renderHook } from "@testing-library/react-native";
import { useToday } from "../useToday";

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 11, 31, 23, 50) });
});

it("gives the start of the day", async () => {
  const { result } = await renderHook(() => useToday());

  expect(result.current).toEqual(new Date(2026, 11, 31));
});

it("moves to the new day when the app comes back into view", async () => {
  const comeBack = trackAppState();
  const { result } = await renderHook(() => useToday());

  jest.setSystemTime(new Date(2027, 0, 1, 8));
  await comeBack();

  expect(result.current).toEqual(new Date(2027, 0, 1));
});

it("moves to the new day on a render", async () => {
  const { result, rerender } = await renderHook(() => useToday());

  jest.setSystemTime(new Date(2027, 0, 1, 8));
  await rerender(undefined);

  expect(result.current).toEqual(new Date(2027, 0, 1));
});
