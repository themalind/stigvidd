// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import AddToUserFavorite from "@/components/trail/user-action-bar/add-user-favorite";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent } from "@testing-library/react-native";

const user = userEvent.setup();

let mockIsAuthenticated = true;
jest.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ isAuthenticated: mockIsAuthenticated }),
}));

const mockAdd = jest.fn();
const mockRemove = jest.fn();
let mockFavorites: { identifier: string }[] = [];

jest.mock("@/atoms/user-atoms", () => {
  const { atom } = jest.requireActual("jotai");
  return {
    userFavoritesAtom: atom(() => ({ data: mockFavorites })),
    addToFavoritesAtom: atom(() => ({ mutate: mockAdd, isPending: false })),
    removeFromFavoritesAtom: atom(() => ({ mutate: mockRemove, isPending: false })),
  };
});

beforeEach(() => {
  mockIsAuthenticated = true;
  mockFavorites = [];
});

it("offers an outlined heart that adds the trail to the favourites", async () => {
  await renderWithProviders(<AddToUserFavorite trailIdentifier="trail-1" />);

  expect(screen.getByTestId("icon-favorite-border")).toBeOnTheScreen();
  await user.press(screen.getByText("Favorit"));

  expect(mockAdd).toHaveBeenCalledWith("trail-1", expect.anything());
});

it("offers a filled heart that removes a favourite", async () => {
  mockFavorites = [{ identifier: "trail-1" }];
  await renderWithProviders(<AddToUserFavorite trailIdentifier="trail-1" />);

  expect(screen.getByTestId("icon-favorite")).toBeOnTheScreen();
  await user.press(screen.getByText("Favorit"));

  expect(mockRemove).toHaveBeenCalledWith("trail-1", expect.anything());
});

it("names the favourites when it asks for a sign-in", async () => {
  mockIsAuthenticated = false;
  await renderWithProviders(<AddToUserFavorite trailIdentifier="trail-1" />);
  await user.press(screen.getByText("Favorit"));

  expect(screen.getByText("Du behöver vara inloggad för att lägga till i favoriter.")).toBeOnTheScreen();
});
