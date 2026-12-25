// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { renderHook } from "@testing-library/react-native";
import { useTabPressToTop } from "../useTabPressToTop";

jest.unmock("@/hooks/useTabPressToTop");

const mockUseScrollToTop = jest.fn();

jest.mock("expo-router", () => ({
  useScrollToTop: (target: unknown) => mockUseScrollToTop(target),
}));

it("hands the router the screen's own way to the top", async () => {
  const scrollToTop = jest.fn();

  await renderHook(() => useTabPressToTop(scrollToTop));

  expect(mockUseScrollToTop).toHaveBeenCalledWith({ current: { scrollToTop } });
});
