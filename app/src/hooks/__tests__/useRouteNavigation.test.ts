// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { useRouteNavigation } from "@/hooks/useRouteNavigation";
import { renderHook } from "@testing-library/react-native";

let mockPathname = "/";
let mockRootState: unknown;
const mockNavigationRef = { getRootState: () => mockRootState };

jest.mock("expo-router", () => ({
  usePathname: () => mockPathname,
  useNavigationContainerRef: () => mockNavigationRef,
}));

it("reads the path and state of the moment from the object it first gave", async () => {
  mockPathname = "/";
  mockRootState = undefined;
  const { result, rerender } = await renderHook(() => useRouteNavigation());
  const first = result.current;

  mockPathname = "/trails";
  mockRootState = { routes: [] };
  await rerender({});

  expect(first.currentPath()).toBe("/trails");
  expect(first.rootState()).toBe(mockRootState);
  expect(result.current).toBe(first);
});
