// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import DialogFrame, { DialogAction } from "@/components/dialog/dialog-frame";
import { SCRIM_COLOR } from "@/components/dialog/modal-scrim";
import { DIALOG_BORDER_RADIUS } from "@/constants/constants";
import { AppDarkTheme, AppDefaultTheme } from "@/constants/theme";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent } from "@testing-library/react-native";
import { Text } from "react-native";

const user = userEvent.setup();

const onDismiss = jest.fn();
const onConfirm = jest.fn();

function show(
  props: Partial<React.ComponentProps<typeof DialogFrame>> = {},
  theme: typeof AppDefaultTheme | typeof AppDarkTheme = AppDefaultTheme,
) {
  const actions: DialogAction[] = props.actions ?? [
    { label: "Ta bort", onPress: onConfirm, testID: "confirm" },
    { label: "Avbryt", onPress: onDismiss, variant: "text", testID: "cancel" },
  ];
  return renderWithProviders(
    <DialogFrame visible onDismiss={onDismiss} title="Ta bort promenad" {...props} actions={actions}>
      <Text>Vill du ta bort promenaden?</Text>
    </DialogFrame>,
    { theme },
  );
}

function icon(name: string) {
  return screen.getByTestId(`icon-${name}`, { includeHiddenElements: true });
}

it("shows its title, its body and its buttons", async () => {
  await show();

  expect(screen.getByText("Ta bort promenad")).toBeOnTheScreen();
  expect(screen.getByText("Vill du ta bort promenaden?")).toBeOnTheScreen();
  expect(screen.getByText("Ta bort")).toBeOnTheScreen();
  expect(screen.getByText("Avbryt")).toBeOnTheScreen();
});

it("renders nothing, and dims nothing, while it is hidden", async () => {
  await show({ visible: false });

  expect(screen.queryByText("Ta bort promenad")).not.toBeOnTheScreen();
  expect(screen.queryByTestId("modal-scrim", { includeHiddenElements: true })).not.toBeOnTheScreen();
});

it("dims the screen behind it like the app's other modals", async () => {
  await show();

  expect(screen.getByTestId("modal-scrim", { includeHiddenElements: true })).toHaveStyle({
    backgroundColor: SCRIM_COLOR,
  });
});

it("sits on the theme's surface with the shared radius, in both themes", async () => {
  const { unmount } = await show();
  expect(screen.getByTestId("dialog-surface")).toHaveStyle({
    backgroundColor: AppDefaultTheme.colors.surface,
    borderRadius: DIALOG_BORDER_RADIUS,
  });

  await unmount();
  await show({}, AppDarkTheme);
  expect(screen.getByTestId("dialog-surface")).toHaveStyle({ backgroundColor: AppDarkTheme.colors.surface });
});

it("takes its own colours, swapped on the main button", async () => {
  await show({ colors: { background: "#123456", text: "#fedcba" } });

  expect(screen.getByTestId("dialog-surface")).toHaveStyle({ backgroundColor: "#123456" });
  expect(screen.getByText("Ta bort promenad")).toHaveStyle({ color: "#fedcba" });
  expect(screen.getByTestId("confirm-container")).toHaveStyle({ backgroundColor: "#fedcba" });
  expect(screen.getByText("Ta bort")).toHaveStyle({ color: "#123456" });
  expect(screen.getByText("Avbryt")).toHaveStyle({ color: "#fedcba" });
});

it("leads the title with a small icon in the accent colour", async () => {
  await show({ icon: "lock-outline" });

  expect(icon("lock-outline").props.size).toBe(18);
  expect(icon("lock-outline").props.color).toBe(AppDefaultTheme.colors.primary);
  expect(screen.getByText("Ta bort promenad")).toHaveStyle({ fontSize: 18, fontWeight: "700", letterSpacing: 0.4 });
  expect(screen.getByTestId("dialog-header")).toHaveStyle({ flexDirection: "row", justifyContent: "space-between" });
});

it("turns the icon red for a destructive dialog", async () => {
  await show({ icon: "delete-outline", tone: "danger" });

  expect(icon("delete-outline").props.color).toBe(AppDefaultTheme.colors.error);
});

it("offers a close cross only when asked to", async () => {
  const { rerender } = await show();
  expect(screen.queryByTestId("dialog-close")).not.toBeOnTheScreen();

  await rerender(
    <DialogFrame visible onDismiss={onDismiss} title="Info" showClose actions={[]}>
      <Text>Text</Text>
    </DialogFrame>,
  );
  await user.press(screen.getByRole("button", { name: "Stäng" }));

  expect(onDismiss).toHaveBeenCalledTimes(1);
  expect(screen.getByTestId("dialog-close").props.accessibilityLabel).toBe("Stäng");
});

it("calls back the button that was pressed", async () => {
  await show();

  await user.press(screen.getByRole("button", { name: "Ta bort" }));
  expect(onConfirm).toHaveBeenCalledTimes(1);
  expect(onDismiss).not.toHaveBeenCalled();

  await user.press(screen.getByRole("button", { name: "Avbryt" }));
  expect(onDismiss).toHaveBeenCalledTimes(1);
});

it("fills the main button and leaves the secondary one as text", async () => {
  await show();

  expect(screen.getByTestId("confirm-container")).toHaveStyle({ backgroundColor: AppDefaultTheme.colors.primary });
  expect(screen.getByTestId("cancel-container")).not.toHaveStyle({ backgroundColor: AppDefaultTheme.colors.primary });
});

it("paints a danger button in the error colour", async () => {
  await show({
    actions: [
      { label: "Ta bort", onPress: onConfirm, variant: "danger", testID: "confirm" },
      { label: "Avbryt", onPress: onDismiss, variant: "text", testID: "cancel" },
    ],
  });

  expect(screen.getByTestId("confirm-container")).toHaveStyle({ backgroundColor: AppDefaultTheme.colors.error });
});

it("writes a dangerText button in the error colour, without a fill", async () => {
  await show({
    actions: [
      { label: "Radera allt", onPress: onConfirm, variant: "dangerText", testID: "confirm" },
      { label: "Avbryt", onPress: onDismiss, variant: "text", testID: "cancel" },
    ],
  });

  expect(screen.getByTestId("confirm-text")).toHaveStyle({ color: AppDefaultTheme.colors.error });
  expect(screen.getByTestId("confirm-container")).not.toHaveStyle({ backgroundColor: AppDefaultTheme.colors.error });
});

it("closes on a tap outside", async () => {
  await show();

  await user.press(screen.getByRole("button", { name: "Stäng rutan" }));

  expect(onDismiss).toHaveBeenCalledTimes(1);
});

it("stays put on a tap outside when it needs an explicit answer", async () => {
  await show({ dismissable: false });

  await user.press(screen.getByTestId("dialog-backdrop"));

  expect(onDismiss).not.toHaveBeenCalled();
});
