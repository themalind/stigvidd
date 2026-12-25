// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { act, renderHook } from "@testing-library/react-native";
import { useTickingNow } from "../useTickingNow";

const START = 1_796_464_800_000;

beforeEach(() => {
  jest.useFakeTimers({ now: START });
});

async function pass(ms: number) {
  await act(() => {
    jest.advanceTimersByTime(ms);
  });
}

it("moves once a second while ticking", async () => {
  const { result } = await renderHook(() => useTickingNow(true));
  expect(result.current).toBe(START);

  await pass(999);
  expect(result.current).toBe(START);

  await pass(1);
  expect(result.current).toBe(START + 1000);
});

it("stands still once it stops ticking", async () => {
  const { result, rerender } = await renderHook(({ ticking }: { ticking: boolean }) => useTickingNow(ticking), {
    initialProps: { ticking: true },
  });
  await pass(2000);

  await rerender({ ticking: false });
  await pass(5000);

  expect(result.current).toBe(START + 2000);
});
