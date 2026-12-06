// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { snackbarAtom } from "@/atoms/snackbar-atoms";
import { AppDarkTheme, AppDefaultTheme } from "@/constants/theme";
import { getByType } from "@/test/composites";
import { flushUntil, settle } from "@/test/flush";
import { renderWithProviders } from "@/test/render";
import { fireEvent, screen } from "@testing-library/react-native";
import { ActivityIndicator, StyleSheet } from "react-native";
import ProfilePageScreen from "@/app/(tabs)/(profile-stack)/profile-page";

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

jest.mock("@/api/achievements", () => ({
  getAchievementSettings: () => Promise.resolve({ enabled: false, showSecret: false }),
  setAchievementsEnabled: jest.fn(),
  deleteAllAchievements: jest.fn(),
}));

const USER = { identifier: "me", nickName: "stigfinnaren", email: "stig@example.com" };

let clock = 2_000_000;

const MENU = [
  "Mina vänner",
  "Favoriter",
  "Vill gå",
  "Skapa en promenad",
  "Mina egna promenader",
  "Promenader delade med mig",
  "Om Stigvidd",
];

function show({ theme = AppDefaultTheme }: { theme?: typeof AppDefaultTheme | typeof AppDarkTheme } = {}) {
  return renderWithProviders(<ProfilePageScreen />, { theme });
}

beforeEach(() => {
  jest.clearAllMocks();
  mockUserQuery = { data: USER, isLoading: false, isError: false };
  mockIncomingRequests = [];
  mockIncomingSharedHikes = [];
  mockLogout.mockResolvedValue(undefined);
  // keep-comment: guardedNavigate debounces on module state that outlives each test, so the clock only climbs
  jest.spyOn(Date, "now").mockImplementation(() => (clock += 1000));
});

afterEach(() => {
  jest.restoreAllMocks();
});

it("waits for the user rather than showing an empty profile", async () => {
  mockUserQuery = { isLoading: true, isError: false };
  await show();

  expect(getByType(ActivityIndicator)).toBeTruthy();
  expect(screen.queryByText("Mitt Stigvidd")).toBeNull();
});

it("shows the error instead of the menu when the user cannot be loaded", async () => {
  mockUserQuery = { isLoading: false, isError: true, error: new Error("nätverket") };
  await show();

  expect(screen.getByText("Något gick fel")).toBeTruthy();
  expect(screen.queryByText("Mina vänner")).toBeNull();
});

it("lets the user retry loading the profile after a failure", async () => {
  const refetch = jest.fn();
  mockUserQuery = { isLoading: false, isError: true, error: new Error("nätverket"), refetch };
  await show();

  await fireEvent.press(screen.getByText("Försök igen"));

  expect(refetch).toHaveBeenCalledTimes(1);
});

it("names the signed-in user", async () => {
  await show();

  expect(screen.getByText("Mitt Stigvidd")).toBeTruthy();
  expect(screen.getByText("stigfinnaren")).toBeTruthy();
  expect(screen.getByText("stig@example.com")).toBeTruthy();
});

it("offers to collect achievements above the menu", async () => {
  await show();
  await flushUntil(() => screen.queryByTestId("achievements-card"));

  expect(screen.getByText("Samla achievements")).toBeTruthy();
});

it("says nothing about a ban on an ordinary account", async () => {
  await show();

  expect(screen.queryByTestId("account-banned-notice")).toBeNull();
});

it("says the account is banned, since when, and how to get in touch", async () => {
  mockUserQuery = { data: { ...USER, bannedAt: "2026-09-26T10:56:20Z" }, isLoading: false, isError: false };
  await show();

  expect(screen.getByTestId("account-banned-notice")).toBeTruthy();
  expect(screen.getByText("Du har blivit avstängd")).toBeTruthy();
  expect(screen.getByText("Avstängd sedan 2026-09-26")).toBeTruthy();
  expect(screen.getByText("info@stigvidd.se")).toBeTruthy();
  for (const item of MENU) expect(screen.getByText(item)).toBeTruthy();
});

it("lists every part of the profile", async () => {
  await show();

  for (const item of MENU) {
    expect(screen.getByText(item)).toBeTruthy();
  }
});

it("counts the friend requests waiting", async () => {
  mockIncomingRequests = [{ id: "a" }, { id: "b" }, { id: "c" }];
  await show();

  expect(screen.getByText("3")).toBeTruthy();
});

it("counts the hikes shared with the user", async () => {
  mockIncomingSharedHikes = [{ id: "h1" }, { id: "h2" }];
  await show();

  expect(screen.getByText("2")).toBeTruthy();
});

it("shows no badge at all when nothing is waiting", async () => {
  await show();

  expect(screen.queryByText("0")).toBeNull();
});

it("navigates into the part of the profile that was pressed", async () => {
  await show();

  await fireEvent.press(screen.getByText("Mina vänner"));

  expect(mockNavigate).toHaveBeenCalledWith("/(tabs)/(profile-stack)/user/friends");
});

it("sends the about row to the about screen", async () => {
  await show();

  await fireEvent.press(screen.getByText("Om Stigvidd"));

  expect(mockNavigate).toHaveBeenCalledWith("/(tabs)/(profile-stack)/about");
});

// keep-comment: the profile-stack guard swaps in the login screen when the user atom flips; the screen navigates nowhere
it("logs out without navigating", async () => {
  await show();

  await fireEvent.press(screen.getByText("Logga ut"));
  await settle();

  expect(mockLogout).toHaveBeenCalledTimes(1);
  expect(mockNavigate).not.toHaveBeenCalled();
  expect(mockReplace).not.toHaveBeenCalled();
});

it("says so when the logout fails", async () => {
  mockLogout.mockRejectedValue(new Error("keycloak nere"));
  jest.spyOn(console, "log").mockImplementation(() => {});
  const { store } = await show();

  await fireEvent.press(screen.getByText("Logga ut"));
  await settle();

  expect(store.get(snackbarAtom)).toMatchObject({ visible: true, type: "error", message: "Kunde inte logga ut." });
});

it("asks for the password before deleting the account", async () => {
  await show();

  expect(screen.queryByText("Skriv in ditt lösenord")).toBeNull();
  await fireEvent.press(screen.getByText("Radera konto"));
  await flushUntil(() => screen.queryByText("Skriv in ditt lösenord"));

  expect(screen.getByText("Skriv in ditt lösenord")).toBeTruthy();
  expect(mockDeleteAccount).not.toHaveBeenCalled();
});

it("closes the delete modal again without deleting anything", async () => {
  await show();

  await fireEvent.press(screen.getByText("Radera konto"));
  await flushUntil(() => screen.queryByTestId("delete-account-close"));
  await fireEvent.press(screen.getByTestId("delete-account-close"));
  await settle();

  expect(mockDeleteAccount).not.toHaveBeenCalled();
});

it("has no theme toggle of its own", async () => {
  await show();

  expect(screen.queryByTestId("profile-theme-toggle")).toBeNull();
});

// keep-comment: the avatar is drawn for a light background; on the dark theme it is a different file
it("uses the wizard that matches the theme on screen", async () => {
  await show();
  const light = screen.getByTestId("profile-avatar").props.source;

  await screen.unmount();
  await show({ theme: AppDarkTheme });

  expect(screen.getByTestId("profile-avatar").props.source).not.toEqual(light);
});

it("fills the screen with the theme's background", async () => {
  await show();

  expect(StyleSheet.flatten(screen.getByTestId("profile-scroll").props.contentContainerStyle)).toMatchObject({
    flexGrow: 1,
    padding: 10,
    gap: 10,
    backgroundColor: AppDefaultTheme.colors.background,
  });
});

it("fills the screen with the dark theme's background too", async () => {
  await show({ theme: AppDarkTheme });

  expect(StyleSheet.flatten(screen.getByTestId("profile-scroll").props.contentContainerStyle)).toMatchObject({
    backgroundColor: AppDarkTheme.colors.background,
  });
});

it("draws the avatar as a bordered circle", async () => {
  await show();

  expect(screen.getByTestId("profile-avatar")).toHaveStyle({
    height: 80,
    width: 80,
    borderRadius: 50,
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

  expect(screen.getByText("Mina vänner")).toBeTruthy();
  expect(screen.queryByText("Något gick fel")).toBeNull();
});
