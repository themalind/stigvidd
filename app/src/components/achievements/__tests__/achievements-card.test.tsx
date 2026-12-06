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
import AchievementsCard from "../achievements-card";

const mockGetSettings = jest.fn();
const mockSetEnabled = jest.fn();
const mockDeleteAll = jest.fn();
jest.mock("@/api/achievements", () => ({
  getAchievementSettings: (...args: unknown[]) => mockGetSettings(...args),
  setAchievementsEnabled: (...args: unknown[]) => mockSetEnabled(...args),
  deleteAllAchievements: (...args: unknown[]) => mockDeleteAll(...args),
}));

async function show(enabled: boolean, theme = AppDefaultTheme) {
  mockGetSettings.mockResolvedValue({ enabled, showSecret: false });
  const rendered = await renderWithProviders(<AchievementsCard />, { theme });
  await flushUntil(() => screen.queryByTestId("achievements-card"));
  return rendered;
}

async function openOffDialog() {
  const rendered = await show(true);
  await fireEvent.press(screen.getByTestId("achievements-turn-off"));
  await settle();
  return rendered;
}

beforeEach(() => {
  jest.clearAllMocks();
});

it("invites to turn on, and says the saved walks count straight away", async () => {
  await show(false);

  expect(screen.getByText("Samla achievements")).toBeTruthy();
  expect(screen.getByText(/Dina sparade promenader räknas direkt\./)).toBeTruthy();
  expect(screen.getByTestId("achievements-turn-on")).toBeTruthy();
  expect(screen.queryByTestId("achievements-turn-off")).toBeNull();
});

it("turns on, and shows the on state from the server's answer", async () => {
  mockSetEnabled.mockResolvedValue({ enabled: true, showSecret: false });
  await show(false);

  await fireEvent.press(screen.getByTestId("achievements-turn-on"));
  await flushUntil(() => screen.queryByTestId("achievements-turn-off"));

  expect(mockSetEnabled).toHaveBeenCalledWith(true);
  expect(screen.queryByTestId("achievements-turn-on")).toBeNull();
});

it("says so when turning on fails, and stays off", async () => {
  mockSetEnabled.mockRejectedValue(new Error("nere"));
  const { store } = await show(false);

  await fireEvent.press(screen.getByTestId("achievements-turn-on"));
  await settle();

  expect(store.get(snackbarAtom)).toMatchObject({ visible: true, type: "error" });
  expect(screen.getByTestId("achievements-turn-on")).toBeTruthy();
});

it("asks before turning off, with keep, delete and cancel", async () => {
  await openOffDialog();

  expect(screen.getByText("Stäng av achievements?")).toBeTruthy();
  expect(screen.getByTestId("achievements-off-dialog-turn-off")).toBeTruthy();
  expect(screen.getByTestId("achievements-off-dialog-delete")).toHaveTextContent("Stäng av och radera allt");
  expect(screen.getByTestId("achievements-off-dialog-cancel")).toBeTruthy();
  expect(mockSetEnabled).not.toHaveBeenCalled();
});

it("shows the delete choice as red text, in light and dark", async () => {
  for (const theme of [AppDefaultTheme, AppDarkTheme]) {
    mockGetSettings.mockResolvedValue({ enabled: true, showSecret: false });
    const { unmount } = await renderWithProviders(<AchievementsCard />, { theme });
    await flushUntil(() => screen.queryByTestId("achievements-turn-off"));
    await fireEvent.press(screen.getByTestId("achievements-turn-off"));
    await settle();

    expect(screen.getByTestId("achievements-off-dialog-delete-text")).toHaveStyle({ color: theme.colors.error });
    await unmount();
  }
});

it("turns off and keeps everything", async () => {
  mockSetEnabled.mockResolvedValue({ enabled: false, showSecret: false });
  await openOffDialog();

  await fireEvent.press(screen.getByTestId("achievements-off-dialog-turn-off"));
  await flushUntil(() => screen.queryByTestId("achievements-turn-on"));

  expect(mockSetEnabled).toHaveBeenCalledWith(false);
  expect(mockDeleteAll).not.toHaveBeenCalled();
});

it("turns off and deletes everything", async () => {
  mockDeleteAll.mockResolvedValue(undefined);
  await openOffDialog();

  await fireEvent.press(screen.getByTestId("achievements-off-dialog-delete"));
  await flushUntil(() => screen.queryByTestId("achievements-turn-on"));

  expect(mockDeleteAll).toHaveBeenCalledTimes(1);
  expect(mockSetEnabled).not.toHaveBeenCalled();
});

it("says so when deleting fails, and stays on", async () => {
  mockDeleteAll.mockRejectedValue(new Error("nere"));
  const { store } = await openOffDialog();

  await fireEvent.press(screen.getByTestId("achievements-off-dialog-delete"));
  await settle();

  expect(store.get(snackbarAtom)).toMatchObject({ visible: true, type: "error" });
  expect(screen.getByTestId("achievements-turn-off")).toBeTruthy();
});

it("cancels without changing anything", async () => {
  await openOffDialog();

  await fireEvent.press(screen.getByTestId("achievements-off-dialog-cancel"));
  await settle();

  expect(mockSetEnabled).not.toHaveBeenCalled();
  expect(mockDeleteAll).not.toHaveBeenCalled();
  expect(screen.getByTestId("achievements-turn-off")).toBeTruthy();
});

it("shows nothing until the settings are known", async () => {
  mockGetSettings.mockReturnValue(new Promise(() => {}));
  await renderWithProviders(<AchievementsCard />);
  await settle();

  expect(screen.queryByTestId("achievements-card")).toBeNull();
});
