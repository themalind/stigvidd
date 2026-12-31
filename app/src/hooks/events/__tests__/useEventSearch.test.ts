// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { trackAppState } from "@/test/app-state";
import { act, renderHook } from "@testing-library/react-native";
import { useEventSearch } from "../useEventSearch";

jest.mock("@/hooks/location/useUserLocation", () => ({ useRealUserLocation: () => null }));

it("asks for the new day's events once the app comes back the day after", async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 28, 20) });
  const comeBack = trackAppState();
  const { result } = await renderHook(() => useEventSearch(false));
  await act(async () => result.current.update({ when: "today" }));
  expect(result.current.upcoming.from).toBe(new Date(2026, 11, 28).toISOString());

  jest.setSystemTime(new Date(2026, 11, 29, 8));
  await comeBack();

  expect(result.current.upcoming.from).toBe(new Date(2026, 11, 29).toISOString());
});
