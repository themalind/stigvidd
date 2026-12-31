// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { achievement } from "@/test/fixtures/achievement";
import { defined } from "@/test/defined";
import { renderWithProviders } from "@/test/render";
import { knownBadges } from "@/utils/achievements/badges";
import { screen } from "@testing-library/react-native";
import BadgeDialog from "../badge-dialog";

it("ticks this week once a walk is counted in it", async () => {
  jest.useFakeTimers({ now: new Date(2026, 11, 31, 12) });
  const weeks = achievement({
    key: "weeks.4",
    iconKey: "weeks",
    progress: { current: 2, target: 4, latestWeek: "2026-12-28" },
  });

  await renderWithProviders(
    <BadgeDialog badge={defined(knownBadges([weeks])[0], "badge")} visible onDismiss={jest.fn()} />,
  );

  expect(screen.getByLabelText("Den här veckan, klar")).toBeOnTheScreen();
});
