// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import ContributionInfo from "@/components/trail/contribution-info";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent, waitFor } from "@testing-library/react-native";

const user = userEvent.setup();

const TITLE = "Om användarpromenader";

async function open() {
  await renderWithProviders(<ContributionInfo />);
  await user.press(screen.getByRole("button", { name: "Om användarpromenader" }));
}

it("stays closed until the button is pressed", async () => {
  await renderWithProviders(<ContributionInfo />);

  expect(screen.queryByText(TITLE)).not.toBeOnTheScreen();
  expect(screen.getByLabelText(TITLE)).toBeOnTheScreen();
});

it("says the walk is user-made, self-assessed, unmarked and walked at one's own risk", async () => {
  await open();

  expect(screen.getByText(TITLE)).toBeOnTheScreen();
  expect(screen.getAllByTestId("contribution-info-card")).toHaveLength(4);
  expect(screen.getByText(/ingen officiell led/)).toBeOnTheScreen();
  expect(screen.getByText(/Svårighetsgraden är användarens egen bedömning\./)).toBeOnTheScreen();
  expect(screen.getByText(/Användarpromenader är inte märkta med någon ledsymbol/)).toBeOnTheScreen();
  expect(screen.getByText("Du går på eget ansvar")).toBeOnTheScreen();
});

it("closes from the Ok button", async () => {
  await open();

  await user.press(screen.getByRole("button", { name: "Ok" }));
  // keep-comment: Paper's Modal stays mounted until its exit animation ends
  await waitFor(() => expect(screen.queryByText(TITLE)).not.toBeOnTheScreen());
});
