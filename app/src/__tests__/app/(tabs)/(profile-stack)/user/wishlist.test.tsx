// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { snackbarAtom } from "@/atoms/snackbar-atoms";
import { savedTrail } from "@/test/fixtures/trail";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent } from "@testing-library/react-native";
import WishlistScreen from "@/app/(tabs)/(profile-stack)/user/wishlist";

const user = userEvent.setup();

let mockWishlistQuery: {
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
    userWishlistAtom: atom(() => mockWishlistQuery),
    removeFromWishlistAtom: atom(() => ({ mutate: mockRemove })),
  };
});

jest.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ isAuthenticated: true, logout: jest.fn() }) }));

jest.mock("@/hooks/location/useUserLocation", () => ({ useRealUserLocation: () => null }));

beforeEach(() => {
  mockWishlistQuery = { data: [savedTrail()], isLoading: false, isError: false };
});

it("shows the wishlist under its own title", async () => {
  await renderWithProviders(<WishlistScreen />);

  expect(screen.getByText("Vill gå")).toBeOnTheScreen();
  expect(screen.getByText("Kvarnstigen")).toBeOnTheScreen();
});

it("removes a trail from the wishlist, not from another list", async () => {
  await renderWithProviders(<WishlistScreen />);

  await user.press(screen.getByRole("button", { name: "Ta bort" }));

  expect(mockRemove).toHaveBeenCalledWith("trail-1", expect.anything());
});

it("says when a trail could not be removed from the wishlist", async () => {
  mockRemove.mockImplementation((_id, { onError }) => onError(new Error("500")));
  const { store } = await renderWithProviders(<WishlistScreen />);

  await user.press(screen.getByRole("button", { name: "Ta bort" }));

  expect(mockRemove).toHaveBeenCalledWith("trail-1", expect.anything());
  expect(store.get(snackbarAtom)).toMatchObject({ visible: true, type: "error" });
});

it("offers a way back and a retry when the wishlist fails to load", async () => {
  const refetch = jest.fn();
  mockWishlistQuery = { isLoading: false, isError: true, error: new Error("nätverket"), refetch };
  await renderWithProviders(<WishlistScreen />);

  expect(screen.getByTestId("back-button")).toBeOnTheScreen();
  await user.press(screen.getByText("Försök igen"));

  expect(refetch).toHaveBeenCalledTimes(1);
  expect(screen.queryByText("Vill gå")).not.toBeOnTheScreen();
});

it("keeps the wishlist on screen when a later refetch fails", async () => {
  mockWishlistQuery = { data: [savedTrail()], isLoading: false, isError: true, error: new Error("nätverket") };
  await renderWithProviders(<WishlistScreen />);

  expect(screen.getByText("Kvarnstigen")).toBeOnTheScreen();
  expect(screen.queryByText("Försök igen")).not.toBeOnTheScreen();
});

it("says how to fill the wishlist when it is empty", async () => {
  mockWishlistQuery = { data: [], isLoading: false, isError: false };
  await renderWithProviders(<WishlistScreen />);

  expect(screen.getByText("Spara leder du vill gå")).toBeOnTheScreen();
});
