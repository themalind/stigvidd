// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import PasswordInputField from "@/components/auth/password-input-field";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent } from "@testing-library/react-native";

const user = userEvent.setup();

it("shows and hides the password, and the button says which it does", async () => {
  await renderWithProviders(<PasswordInputField label="Lösenord" />);
  expect(screen.getByLabelText("Lösenord")).toHaveProp("secureTextEntry", true);

  await user.press(screen.getByRole("button", { name: "Visa lösenord" }));
  expect(screen.getByLabelText("Lösenord")).toHaveProp("secureTextEntry", false);

  await user.press(screen.getByRole("button", { name: "Dölj lösenord" }));
  expect(screen.getByLabelText("Lösenord")).toHaveProp("secureTextEntry", true);
});
