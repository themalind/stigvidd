// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import BackToTopButton from "@/components/layout/back-to-top-button";
import { AppDefaultTheme } from "@/constants/theme";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent } from "@testing-library/react-native";

const user = userEvent.setup();

it("draws nothing while hidden", async () => {
  await renderWithProviders(<BackToTopButton visible={false} onPress={jest.fn()} />);

  expect(screen.queryByTestId("back-to-top")).not.toBeOnTheScreen();
});

it("scrolls to the top when pressed", async () => {
  const onPress = jest.fn();
  await renderWithProviders(<BackToTopButton visible onPress={onPress} />);

  await user.press(screen.getByRole("button", { name: "Tillbaka till toppen" }));

  expect(onPress).toHaveBeenCalledTimes(1);
});

it("is a raised round button on the surface colour", async () => {
  await renderWithProviders(<BackToTopButton visible onPress={jest.fn()} />);

  expect(screen.getByTestId("back-to-top")).toHaveStyle({
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: AppDefaultTheme.colors.surface,
  });
});
