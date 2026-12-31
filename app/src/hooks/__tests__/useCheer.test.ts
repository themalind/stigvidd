// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { useCheer } from "@/hooks/useCheer";
import "@/i18n";
import { renderHook } from "@testing-library/react-native";

it.each([
  { random: 0, cheer: "Yay!" },
  { random: 0.7, cheer: "Whoop whoop!" },
  { random: 0.99, cheer: "Wow!" },
])("cheers $cheer when chance has it, and keeps to it", async ({ random, cheer }) => {
  const chance = jest.spyOn(Math, "random").mockReturnValue(random);
  const { result, rerender } = await renderHook(() => useCheer());
  expect(result.current).toBe(cheer);

  chance.mockReturnValue(0.3);
  await rerender(undefined);

  expect(result.current).toBe(cheer);
});
