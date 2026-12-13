// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { act, renderHook } from "@testing-library/react-native";
import type { NativeScrollEvent, NativeSyntheticEvent } from "react-native";
import { BACK_TO_TOP_OFFSET, type TopScrollable, useBackToTop } from "../useBackToTop";

function scrolledTo(y: number) {
  return { nativeEvent: { contentOffset: { x: 0, y } } } as NativeSyntheticEvent<NativeScrollEvent>;
}

async function scrollTo(onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void, y: number) {
  await act(() => {
    onScroll(scrolledTo(y));
  });
}

it("stays hidden until the list is scrolled past the offset", async () => {
  const { result } = await renderHook(() => useBackToTop<TopScrollable>());
  expect(result.current.visible).toBe(false);

  await scrollTo(result.current.onScroll, BACK_TO_TOP_OFFSET);
  expect(result.current.visible).toBe(false);

  await scrollTo(result.current.onScroll, BACK_TO_TOP_OFFSET + 1);
  expect(result.current.visible).toBe(true);
});

it("hides again on the way back up", async () => {
  const { result } = await renderHook(() => useBackToTop<TopScrollable>());
  await scrollTo(result.current.onScroll, 900);

  await scrollTo(result.current.onScroll, 100);

  expect(result.current.visible).toBe(false);
});

it("hides on request, as after a programmatic jump to the top", async () => {
  const { result } = await renderHook(() => useBackToTop<TopScrollable>());
  await scrollTo(result.current.onScroll, 900);

  await act(() => {
    result.current.hide();
  });

  expect(result.current.visible).toBe(false);
});

it("scrolls a FlatList by offset", async () => {
  const scrollToOffset = jest.fn();
  const { result } = await renderHook(() => useBackToTop<TopScrollable>());
  result.current.ref.current = { scrollToOffset };

  result.current.scrollToTop();

  expect(scrollToOffset).toHaveBeenCalledWith({ offset: 0, animated: true });
});

it("scrolls a ScrollView by position", async () => {
  const scrollTo = jest.fn();
  const { result } = await renderHook(() => useBackToTop<TopScrollable>());
  result.current.ref.current = { scrollTo };

  result.current.scrollToTop();

  expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: true });
});

it("scrolls a SectionList through its scroll responder", async () => {
  const scrollTo = jest.fn();
  const { result } = await renderHook(() => useBackToTop<TopScrollable>());
  result.current.ref.current = { getScrollResponder: () => ({ scrollTo }) };

  result.current.scrollToTop();

  expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: true });
});
