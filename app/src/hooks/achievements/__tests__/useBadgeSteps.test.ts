// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { useBadgeSteps } from "@/hooks/achievements/useBadgeSteps";
import { defined } from "@/test/defined";
import { achievement } from "@/test/fixtures/achievement";
import { renderHookWithProviders } from "@/test/render";
import { knownBadges } from "@/utils/achievements/badges";

it("gives two visited areas with the same name a key each", async () => {
  const visited = achievement({
    key: "areas.visited.3",
    iconKey: "areas-visited",
    progress: { current: 2, target: 3, areas: ["Rya åsar", "Rya åsar"] },
  });
  const badge = defined(knownBadges([visited])[0], "the badge");

  const { result } = await renderHookWithProviders(() => useBadgeSteps(badge));

  expect(result.current.map((step) => step.name)).toEqual(["Rya åsar", "Rya åsar"]);
  expect(new Set(result.current.map((step) => step.key)).size).toBe(2);
});
