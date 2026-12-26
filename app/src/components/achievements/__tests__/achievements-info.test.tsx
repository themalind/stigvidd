// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { renderWithProviders } from "@/test/render";
import { screen, userEvent } from "@testing-library/react-native";
import AchievementsInfo from "../achievements-info";

const user = userEvent.setup();

it("explains what counts, and that only Gå leden fills in a trail", async () => {
  await renderWithProviders(<AchievementsInfo />);
  expect(screen.queryByTestId("achievements-info")).not.toBeOnTheScreen();

  await user.press(screen.getByRole("button", { name: "Så funkar achievements" }));

  expect(screen.getAllByTestId("achievements-info-card")).toHaveLength(5);
  expect(screen.getByText(/både när du spelar in en egen promenad och när du använder Gå leden/)).toBeOnTheScreen();
  expect(screen.getByText(/En egen promenad fyller inte i leden/)).toBeOnTheScreen();
});
