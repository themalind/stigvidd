// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { snackbarAtom } from "@/atoms/snackbar-atoms";
import { AppDarkTheme, AppDefaultTheme } from "@/constants/theme";
import { flushUntil, settle } from "@/test/flush";
import { renderWithProviders } from "@/test/render";
import { fireEvent, screen } from "@testing-library/react-native";
import TurnOffAchievements from "../turn-off-achievements";

const mockSetEnabled = jest.fn();
const mockDeleteAll = jest.fn();
jest.mock("@/api/achievements", () => ({
  getAchievementSettings: () => Promise.resolve({ enabled: true, showSecret: false }),
  setAchievementsEnabled: (...args: unknown[]) => mockSetEnabled(...args),
  deleteAllAchievements: (...args: unknown[]) => mockDeleteAll(...args),
}));

const onTurnedOff = jest.fn();

async function openDialog(theme = AppDefaultTheme) {
  const rendered = await renderWithProviders(<TurnOffAchievements onTurnedOff={onTurnedOff} />, { theme });
  await fireEvent.press(screen.getByTestId("achievements-turn-off"));
  await settle();
  return rendered;
}

beforeEach(() => {
  jest.clearAllMocks();
});

it("asks before turning off, with keep, delete and cancel", async () => {
  await openDialog();

  expect(screen.getByText("Stäng av achievements?")).toBeTruthy();
  expect(screen.getByTestId("achievements-off-dialog-turn-off")).toBeTruthy();
  expect(screen.getByTestId("achievements-off-dialog-delete")).toHaveTextContent("Stäng av och radera allt");
  expect(screen.getByTestId("achievements-off-dialog-cancel")).toBeTruthy();
  expect(mockSetEnabled).not.toHaveBeenCalled();
});

it("shows the delete choice as red text, in light and dark", async () => {
  for (const theme of [AppDefaultTheme, AppDarkTheme]) {
    const { unmount } = await openDialog(theme);

    expect(screen.getByTestId("achievements-off-dialog-delete-text")).toHaveStyle({ color: theme.colors.error });
    await unmount();
  }
});

it("turns off, keeps everything, and says it is done", async () => {
  mockSetEnabled.mockResolvedValue({ enabled: false, showSecret: false });
  await openDialog();

  await fireEvent.press(screen.getByTestId("achievements-off-dialog-turn-off"));
  await flushUntil(() => onTurnedOff.mock.calls.length > 0);

  expect(mockSetEnabled).toHaveBeenCalledWith(false);
  expect(mockDeleteAll).not.toHaveBeenCalled();
});

it("turns off, deletes everything, and says it is done", async () => {
  mockDeleteAll.mockResolvedValue(undefined);
  await openDialog();

  await fireEvent.press(screen.getByTestId("achievements-off-dialog-delete"));
  await flushUntil(() => onTurnedOff.mock.calls.length > 0);

  expect(mockDeleteAll).toHaveBeenCalledTimes(1);
  expect(mockSetEnabled).not.toHaveBeenCalled();
});

it("says so when deleting fails, and stays", async () => {
  mockDeleteAll.mockRejectedValue(new Error("nere"));
  const { store } = await openDialog();

  await fireEvent.press(screen.getByTestId("achievements-off-dialog-delete"));
  await settle();

  expect(store.get(snackbarAtom)).toMatchObject({ visible: true, type: "error" });
  expect(onTurnedOff).not.toHaveBeenCalled();
});

it("cancels without changing anything", async () => {
  await openDialog();

  await fireEvent.press(screen.getByTestId("achievements-off-dialog-cancel"));
  await settle();

  expect(mockSetEnabled).not.toHaveBeenCalled();
  expect(mockDeleteAll).not.toHaveBeenCalled();
  expect(onTurnedOff).not.toHaveBeenCalled();
});
