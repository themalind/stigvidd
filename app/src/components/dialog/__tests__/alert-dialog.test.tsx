// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import AlertDialog from "@/components/dialog/alert-dialog";
import { AppDefaultTheme } from "@/constants/theme";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent, within } from "@testing-library/react-native";
import { Text } from "react-native";

const user = userEvent.setup();

const onDismiss = jest.fn();
const onConfirm = jest.fn();

function props(overrides: Partial<React.ComponentProps<typeof AlertDialog>> = {}) {
  return {
    visible: true,
    onDismiss,
    title: "Ta bort vandringen?",
    infoText: ["Det här går inte att ångra.", "Rutten försvinner också."],
    ...overrides,
  };
}

it("renders the title and every line of the body", async () => {
  await renderWithProviders(<AlertDialog {...props()} />);

  expect(screen.getByText("Ta bort vandringen?")).toBeOnTheScreen();
  expect(screen.getByText("Det här går inte att ångra.")).toBeOnTheScreen();
  expect(screen.getByText("Rutten försvinner också.")).toBeOnTheScreen();
});

it("renders nothing while it is dismissed", async () => {
  await renderWithProviders(<AlertDialog {...props({ visible: false })} />);

  expect(screen.queryByText("Ta bort vandringen?")).not.toBeOnTheScreen();
});

it("labels the dismiss button Ok unless the caller names it", async () => {
  const { rerender } = await renderWithProviders(<AlertDialog {...props()} />);
  expect(screen.getByText("Ok")).toBeOnTheScreen();

  await rerender(<AlertDialog {...props({ cancelText: "Avbryt" })} />);
  expect(screen.getByText("Avbryt")).toBeOnTheScreen();
  expect(screen.queryByText("Ok")).not.toBeOnTheScreen();
});

// A confirm button needs both a label and a handler, or it does nothing and no one can reach it.
it("offers confirmation only when it has both a label and a handler", async () => {
  const { rerender } = await renderWithProviders(<AlertDialog {...props({ confirmText: "Ta bort" })} />);
  expect(screen.queryByText("Ta bort")).not.toBeOnTheScreen();

  await rerender(<AlertDialog {...props({ onConfirm })} />);
  expect(screen.queryByText("Ta bort")).not.toBeOnTheScreen();

  await rerender(<AlertDialog {...props({ confirmText: "Ta bort", onConfirm })} />);
  expect(screen.getByText("Ta bort")).toBeOnTheScreen();
});

it("calls back the button that was pressed", async () => {
  await renderWithProviders(<AlertDialog {...props({ confirmText: "Ta bort", onConfirm })} />);

  await user.press(screen.getByText("Ta bort"));
  expect(onConfirm).toHaveBeenCalledTimes(1);
  expect(onDismiss).not.toHaveBeenCalled();

  await user.press(screen.getByText("Ok"));
  expect(onDismiss).toHaveBeenCalledTimes(1);
});

it("fills the confirm button, and the lone button when there is nothing to confirm", async () => {
  const { rerender } = await renderWithProviders(<AlertDialog {...props({ confirmText: "Ta bort", onConfirm })} />);
  expect(screen.getByTestId("alert-dialog-confirm-container")).toHaveStyle({
    backgroundColor: AppDefaultTheme.colors.primary,
  });
  expect(screen.getByTestId("alert-dialog-cancel-container")).not.toHaveStyle({
    backgroundColor: AppDefaultTheme.colors.primary,
  });

  await rerender(<AlertDialog {...props()} />);
  expect(screen.getByTestId("alert-dialog-cancel-container")).toHaveStyle({
    backgroundColor: AppDefaultTheme.colors.primary,
  });
});

it("makes a danger dialog's confirm button red", async () => {
  await renderWithProviders(<AlertDialog {...props({ confirmText: "Ta bort", onConfirm, tone: "danger" })} />);

  expect(screen.getByTestId("alert-dialog-confirm-container")).toHaveStyle({
    backgroundColor: AppDefaultTheme.colors.error,
  });
});

it("warns in a card of its own when the action cannot be undone", async () => {
  const { rerender } = await renderWithProviders(<AlertDialog {...props()} />);
  expect(screen.queryByTestId("alert-dialog-warning")).not.toBeOnTheScreen();

  await rerender(<AlertDialog {...props({ irreversible: true })} />);
  expect(within(screen.getByTestId("alert-dialog-warning")).getByText("Går inte att ångra")).toBeOnTheScreen();

  await rerender(<AlertDialog {...props({ warning: "Promenaderna raderas för alltid." })} />);
  const warning = screen.getByTestId("alert-dialog-warning");
  expect(within(warning).getByText("Går inte att ångra")).toBeOnTheScreen();
  expect(within(warning).getByText("Promenaderna raderas för alltid.")).toBeOnTheScreen();
});

it("shows the caller's own content with the text", async () => {
  await renderWithProviders(
    <AlertDialog {...props()}>
      <Text>Kontakta oss på hej@stigvidd.se</Text>
    </AlertDialog>,
  );

  expect(screen.getByText("Kontakta oss på hej@stigvidd.se")).toBeOnTheScreen();
});
