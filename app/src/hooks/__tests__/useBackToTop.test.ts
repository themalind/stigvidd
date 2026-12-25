// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { act, renderHook } from "@testing-library/react-native";
import type { NativeScrollEvent, NativeSyntheticEvent } from "react-native";
import { BACK_TO_TOP_SCREENS, useBackToTop } from "../useBackToTop";

const SCREEN_HEIGHT = 800;
const LIMIT = SCREEN_HEIGHT * BACK_TO_TOP_SCREENS;

function scrolledTo(y: number) {
  return {
    nativeEvent: { contentOffset: { x: 0, y }, layoutMeasurement: { width: 400, height: SCREEN_HEIGHT } },
  } as NativeSyntheticEvent<NativeScrollEvent>;
}

async function scrollTo(onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void, y: number) {
  await act(() => {
    onScroll(scrolledTo(y));
  });
}

it("stays hidden until the content is scrolled one and a half screens down", async () => {
  const { result } = await renderHook(() => useBackToTop());
  expect(result.current.visible).toBe(false);

  await scrollTo(result.current.onScroll, LIMIT);
  expect(result.current.visible).toBe(false);

  await scrollTo(result.current.onScroll, LIMIT + 1);
  expect(result.current.visible).toBe(true);
});

it("hides again on the way back up", async () => {
  const { result } = await renderHook(() => useBackToTop());
  await scrollTo(result.current.onScroll, LIMIT + 1);

  await scrollTo(result.current.onScroll, 100);

  expect(result.current.visible).toBe(false);
});

it("hides on request, as after a programmatic jump to the top", async () => {
  const { result } = await renderHook(() => useBackToTop());
  await scrollTo(result.current.onScroll, LIMIT + 1);
  expect(result.current.visible).toBe(true);

  await act(() => {
    result.current.hide();
  });

  expect(result.current.visible).toBe(false);
});
