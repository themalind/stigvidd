// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { snackbarAtom } from "@/atoms/snackbar-atoms";
import { AppDarkTheme, AppDefaultTheme } from "@/constants/theme";
import { queryByType } from "@/test/composites";
import { achievements, titled } from "@/test/fixtures/achievement";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent, waitFor } from "@testing-library/react-native";
import { ActivityIndicator, ScrollView, StyleSheet } from "react-native";
import ProfilePageScreen from "@/app/(tabs)/(profile-stack)/profile-page";

const user = userEvent.setup();

const mockLogout = jest.fn();
const mockDeleteAccount = jest.fn();
const mockNavigate = jest.fn();
const mockReplace = jest.fn();

// keep-comment: the screen only reads the query result; the real atoms would fetch
let mockUserQuery: {
  data?: unknown;
  isLoading: boolean;
  isError: boolean;
  error?: unknown;
  refetch?: () => void;
};
let mockIncomingRequests: unknown[];
let mockIncomingSharedHikes: unknown[];

jest.mock("@/atoms/user-atoms", () => {
  const { atom } = jest.requireActual("jotai");
  return { stigviddUserAtom: atom(() => mockUserQuery) };
});

jest.mock("@/atoms/friends-atoms", () => {
  const { atom } = jest.requireActual("jotai");
  return {
    incomingRequestsAtom: atom(() => ({ data: mockIncomingRequests })),
    incomingSharedHikesAtom: atom(() => ({ data: mockIncomingSharedHikes })),
  };
});

jest.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ logout: mockLogout, deleteAccount: mockDeleteAccount, isAuthenticated: true }),
}));

// keep-comment: the real module talks to Keycloak; the delete modal below it only needs the error class
jest.mock("@/services/keycloak-auth", () => {
  class InvalidCredentialsError extends Error {}
  return { InvalidCredentialsError };
});

jest.mock("expo-router", () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { useEffect } = require("react");
  return {
    useFocusEffect: (callback: () => void) => useEffect(callback, [callback]),
    router: {
      navigate: (...args: unknown[]) => mockNavigate(...args),
      replace: (...args: unknown[]) => mockReplace(...args),
    },
  };
});

const mockGetSettings = jest.fn();
const mockGetAchievements = jest.fn();
jest.mock("@/api/achievements", () => ({
  getAchievementSettings: () => mockGetSettings(),
  getAchievements: () => mockGetAchievements(),
  setAchievementsEnabled: jest.fn(),
  deleteAllAchievements: jest.fn(),
}));

const USER = { identifier: "me", nickName: "stigfinnaren", email: "stig@example.com" };

const MENU = [
  "Mina vänner",
  "Favoriter",
  "Vill gå",
  "Skapa en promenad",
  "Mina egna promenader",
  "Promenader delade med mig",
  "Inställningar",
  "Tema",
  "Integritet",
  "Om Stigvidd",
];

function show({ theme = AppDefaultTheme }: { theme?: typeof AppDefaultTheme | typeof AppDarkTheme } = {}) {
  return renderWithProviders(<ProfilePageScreen />, { theme });
}

beforeEach(() => {
  mockUserQuery = { data: USER, isLoading: false, isError: false };
  mockIncomingRequests = [];
  mockIncomingSharedHikes = [];
  mockLogout.mockResolvedValue(undefined);
  mockGetSettings.mockResolvedValue({ enabled: false });
});

it("waits for the user rather than showing an empty profile", async () => {
  mockUserQuery = { isLoading: true, isError: false };
  await show();

  expect(queryByType(ActivityIndicator)).not.toBeNull();
  expect(screen.queryByText("Mitt Stigvidd")).not.toBeOnTheScreen();
});

it("shows the error instead of the menu when the user cannot be loaded", async () => {
  mockUserQuery = { isLoading: false, isError: true, error: new Error("nätverket") };
  await show();

  expect(screen.getByText("Något gick fel")).toBeOnTheScreen();
  expect(screen.queryByText("Mina vänner")).not.toBeOnTheScreen();
});

it("lets the user retry loading the profile after a failure", async () => {
  const refetch = jest.fn();
  mockUserQuery = { isLoading: false, isError: true, error: new Error("nätverket"), refetch };
  await show();

  await user.press(screen.getByText("Försök igen"));

  expect(refetch).toHaveBeenCalledTimes(1);
});

it("names the signed-in user", async () => {
  await show();

  expect(screen.getByText("Mitt Stigvidd")).toBeOnTheScreen();
  expect(screen.getByText("stigfinnaren")).toBeOnTheScreen();
  expect(screen.getByText("stig@example.com")).toBeOnTheScreen();
});

it("offers to collect achievements above the menu", async () => {
  await show();
  await screen.findByTestId("achievements-card");

  expect(screen.getByText("Samla achievements")).toBeOnTheScreen();
});

it("shows the user's title by their name", async () => {
  mockGetSettings.mockResolvedValue({ enabled: true, selectedTitleKey: "time.night" });
  mockGetAchievements.mockResolvedValue(achievements({ achievements: [titled("time.night", "time-night")] }));
  await show();

  expect(await screen.findByText("Nattugglan")).toBeOnTheScreen();
});

it("drops the title when achievements turn out to be off, as when another phone turned them off", async () => {
  mockGetSettings.mockResolvedValue({ enabled: true, selectedTitleKey: "time.night" });
  mockGetAchievements.mockResolvedValue(achievements({ achievements: [titled("time.night", "time-night")] }));
  const { queryClient } = await show();
  await screen.findByText("Nattugglan");

  queryClient.setQueryData(["achievements", "settings"], { enabled: false, selectedTitleKey: "time.night" });

  await waitFor(() => expect(screen.queryByTestId("title-button")).not.toBeOnTheScreen());
});

it("says nothing about a ban on an ordinary account", async () => {
  await show();

  expect(screen.queryByTestId("account-banned-notice")).not.toBeOnTheScreen();
});

it("says the account is banned, since when, and how to get in touch", async () => {
  mockUserQuery = { data: { ...USER, bannedAt: "2026-09-26T10:56:20Z" }, isLoading: false, isError: false };
  await show();

  expect(screen.getByTestId("account-banned-notice")).toBeOnTheScreen();
  expect(screen.getByText("Du har blivit avstängd")).toBeOnTheScreen();
  expect(screen.getByText("Avstängd sedan 2026-09-26")).toBeOnTheScreen();
  expect(screen.getByText("info@stigvidd.se")).toBeOnTheScreen();
  for (const item of MENU) expect(screen.getByText(item)).toBeOnTheScreen();
});

it("lists every part of the profile", async () => {
  await show();

  for (const item of MENU) {
    expect(screen.getByText(item)).toBeOnTheScreen();
  }
});

it("counts the friend requests waiting", async () => {
  mockIncomingRequests = [{ id: "a" }, { id: "b" }, { id: "c" }];
  await show();

  expect(screen.getByText("3")).toBeOnTheScreen();
});

it("counts the hikes shared with the user", async () => {
  mockIncomingSharedHikes = [{ id: "h1" }, { id: "h2" }];
  await show();

  expect(screen.getByText("2")).toBeOnTheScreen();
});

it("shows no badge at all when nothing is waiting", async () => {
  await show();

  expect(screen.queryByText("0")).not.toBeOnTheScreen();
});

it("navigates into the part of the profile that was pressed", async () => {
  await show();

  await user.press(screen.getByText("Mina vänner"));

  expect(mockNavigate).toHaveBeenCalledWith("/(tabs)/(profile-stack)/user/friends");
});

it("sends the about row to the about screen", async () => {
  await show();

  await user.press(screen.getByText("Om Stigvidd"));

  expect(mockNavigate).toHaveBeenCalledWith("/(tabs)/(profile-stack)/about");
});

// keep-comment: the profile-stack guard swaps in the login screen when the user atom flips; the screen navigates nowhere
it("logs out without navigating", async () => {
  await show();

  await user.press(screen.getByText("Logga ut"));

  expect(mockLogout).toHaveBeenCalledTimes(1);
  expect(mockNavigate).not.toHaveBeenCalled();
  expect(mockReplace).not.toHaveBeenCalled();
});

it("says so when the logout fails", async () => {
  mockLogout.mockRejectedValue(new Error("keycloak nere"));
  jest.spyOn(console, "log").mockImplementation(() => {});
  const { store } = await show();

  await user.press(screen.getByText("Logga ut"));

  expect(store.get(snackbarAtom)).toMatchObject({ visible: true, type: "error", message: "Kunde inte logga ut." });
});

it("asks for the password before deleting the account", async () => {
  await show();

  expect(screen.queryByText("Skriv in ditt lösenord")).not.toBeOnTheScreen();
  await user.press(screen.getByText("Radera konto"));
  expect(await screen.findByText("Skriv in ditt lösenord")).toBeOnTheScreen();
  expect(mockDeleteAccount).not.toHaveBeenCalled();
});

it("closes the delete modal again without deleting anything", async () => {
  await show();

  await user.press(screen.getByText("Radera konto"));
  await screen.findByTestId("delete-account-close");
  await user.press(screen.getByRole("button", { name: "Stäng" }));

  expect(mockDeleteAccount).not.toHaveBeenCalled();
});

it("has no theme toggle of its own", async () => {
  await show();

  expect(screen.queryByTestId("profile-theme-toggle")).not.toBeOnTheScreen();
});

// keep-comment: the avatar is drawn for a light background; on the dark theme it is a different file
it("uses the wizard that matches the theme on screen", async () => {
  await show();
  const light = screen.getByTestId("profile-avatar").props.source;

  await screen.unmount();
  await show({ theme: AppDarkTheme });

  expect(screen.getByTestId("profile-avatar").props.source).not.toEqual(light);
});

it("starts at the top when the tab comes into view", async () => {
  const scrollTo = jest.spyOn(ScrollView.prototype, "scrollTo").mockImplementation(() => {});
  await show();

  expect(scrollTo).toHaveBeenCalledWith({ y: 0, animated: false });
});

it("fills the screen and keeps its content off the edges", async () => {
  await show();

  expect(StyleSheet.flatten(screen.getByTestId("profile-scroll").props.contentContainerStyle)).toMatchObject({
    flexGrow: 1,
    padding: 10,
    paddingTop: 16,
    gap: 10,
  });
});

it("draws the avatar as a bordered circle", async () => {
  await show();

  expect(screen.getByTestId("profile-avatar")).toHaveStyle({
    height: 80,
    width: 80,
    borderRadius: 40,
    borderWidth: 1,
    borderColor: AppDefaultTheme.colors.outline,
  });
});

it("keeps the account actions apart, and underlined", async () => {
  await show();

  expect(screen.getByTestId("profile-account-actions")).toHaveStyle({ alignItems: "center", paddingTop: 30, gap: 20 });
  expect(screen.getByText("Logga ut")).toHaveStyle({ textDecorationLine: "underline" });
  expect(screen.getByText("Radera konto")).toHaveStyle({ textDecorationLine: "underline" });
});

it("keeps the profile on screen when a later refetch fails", async () => {
  mockUserQuery = { data: USER, isLoading: false, isError: true, error: new Error("nätverket") };
  await show();

  expect(screen.getByText("Mina vänner")).toBeOnTheScreen();
  expect(screen.queryByText("Något gick fel")).not.toBeOnTheScreen();
});
