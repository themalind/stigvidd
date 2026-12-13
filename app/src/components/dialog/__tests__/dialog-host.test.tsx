// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { DialogHost } from "@/components/dialog/dialog-host";
import { getDialog, hideDialog, showDialog } from "@/services/dialog";
import { renderWithProviders } from "@/test/render";
import { act, screen, userEvent } from "@testing-library/react-native";

const user = userEvent.setup();

const onOpen = jest.fn();

async function ask() {
  await act(() => {
    showDialog({
      title: "Vägbeskrivning",
      message: "Öppna kartappen?",
      icon: "directions",
      actions: [
        { label: "Öppna", onPress: onOpen },
        { label: "Avbryt", variant: "text" },
      ],
    });
  });
}

afterEach(async () => {
  await act(() => hideDialog());
});

it("draws nothing until something asks", async () => {
  await renderWithProviders(<DialogHost />);

  expect(screen.queryByTestId("dialog-host")).not.toBeOnTheScreen();
});

it("draws what was asked for", async () => {
  await renderWithProviders(<DialogHost />);

  await ask();

  expect(screen.getByText("Vägbeskrivning")).toBeOnTheScreen();
  expect(screen.getByText("Öppna kartappen?")).toBeOnTheScreen();
  expect(screen.getByText("Öppna")).toBeOnTheScreen();
});

it("closes and runs the action that was pressed", async () => {
  await renderWithProviders(<DialogHost />);
  await ask();

  await user.press(screen.getByText("Öppna"));

  expect(onOpen).toHaveBeenCalledTimes(1);
  expect(getDialog()).toBeNull();
  expect(screen.queryByText("Vägbeskrivning")).not.toBeOnTheScreen();
});

it("closes on an action that has nothing to run", async () => {
  await renderWithProviders(<DialogHost />);
  await ask();

  await user.press(screen.getByText("Avbryt"));

  expect(onOpen).not.toHaveBeenCalled();
  expect(getDialog()).toBeNull();
});

it("closes on a tap outside", async () => {
  await renderWithProviders(<DialogHost />);
  await ask();

  await user.press(screen.getByTestId("dialog-host-backdrop"));

  expect(getDialog()).toBeNull();
});
