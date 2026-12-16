// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { snackbarAtom } from "@/atoms/snackbar-atoms";
import { savedTrail } from "@/test/fixtures/trail";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent } from "@testing-library/react-native";
import FavoritesScreen from "@/app/(tabs)/(profile-stack)/user/favorites";

const user = userEvent.setup();

let mockFavoritesQuery: {
  data?: unknown[];
  isLoading: boolean;
  isError: boolean;
  error?: unknown;
  refetch?: () => void;
};
const mockRemove = jest.fn();

jest.mock("@/atoms/user-atoms", () => {
  const { atom } = jest.requireActual("jotai");
  return {
    userFavoritesAtom: atom(() => mockFavoritesQuery),
    removeFromFavoritesAtom: atom(() => ({ mutate: mockRemove })),
  };
});

jest.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ isAuthenticated: true, logout: jest.fn() }) }));

jest.mock("@/hooks/location/useUserLocation", () => ({ useRealUserLocation: () => null }));

beforeEach(() => {
  mockFavoritesQuery = { data: [savedTrail()], isLoading: false, isError: false };
});

it("shows the favourites under their own title", async () => {
  await renderWithProviders(<FavoritesScreen />);

  expect(screen.getByText("Mina favoriter")).toBeOnTheScreen();
  expect(screen.getByText("Kvarnstigen")).toBeOnTheScreen();
});

it("says how to add a favourite when there is none", async () => {
  mockFavoritesQuery = { data: [], isLoading: false, isError: false };
  await renderWithProviders(<FavoritesScreen />);

  expect(screen.getByText(/^Inga Favoriter sparade än/)).toBeOnTheScreen();
});

it("removes a trail from the favourites, not from another list", async () => {
  await renderWithProviders(<FavoritesScreen />);

  await user.press(screen.getByRole("button", { name: "Ta bort" }));

  expect(mockRemove).toHaveBeenCalledWith("trail-1", expect.anything());
});

it("says when a favourite could not be removed", async () => {
  mockRemove.mockImplementation((_id, { onError }) => onError(new Error("500")));
  const { store } = await renderWithProviders(<FavoritesScreen />);

  await user.press(screen.getByRole("button", { name: "Ta bort" }));

  expect(store.get(snackbarAtom)).toMatchObject({ visible: true, type: "error" });
});

it("shows only the spinner while loading", async () => {
  mockFavoritesQuery = { isLoading: true, isError: false };
  await renderWithProviders(<FavoritesScreen />);

  expect(screen.getByRole("progressbar", { name: "Laddar" })).toBeOnTheScreen();
  expect(screen.queryByText("Mina favoriter")).not.toBeOnTheScreen();
});

it("offers a way back and a retry when the favourites fail to load", async () => {
  const refetch = jest.fn();
  mockFavoritesQuery = { isLoading: false, isError: true, error: new Error("nätverket"), refetch };
  await renderWithProviders(<FavoritesScreen />);

  expect(screen.getByTestId("back-button")).toBeOnTheScreen();
  await user.press(screen.getByText("Försök igen"));

  expect(refetch).toHaveBeenCalledTimes(1);
  expect(screen.queryByText("Mina favoriter")).not.toBeOnTheScreen();
});

it("keeps the favourites on screen when a later refetch fails", async () => {
  mockFavoritesQuery = { data: [savedTrail()], isLoading: false, isError: true, error: new Error("nätverket") };
  await renderWithProviders(<FavoritesScreen />);

  expect(screen.getByText("Kvarnstigen")).toBeOnTheScreen();
  expect(screen.queryByText("Försök igen")).not.toBeOnTheScreen();
});
