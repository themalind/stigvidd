// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import AddToUserWishlist from "@/components/trail/user-action-bar/add-to-user-wishlist";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent } from "@testing-library/react-native";

const user = userEvent.setup();

let mockIsAuthenticated = true;
jest.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ isAuthenticated: mockIsAuthenticated }),
}));

const mockAdd = jest.fn();
const mockRemove = jest.fn();
let mockWishlist: { identifier: string }[] = [];

jest.mock("@/atoms/user-atoms", () => {
  const { atom } = jest.requireActual("jotai");
  return {
    userWishlistAtom: atom(() => ({ data: mockWishlist })),
    addToWishlistAtom: atom(() => ({ mutate: mockAdd, isPending: false })),
    removeFromWishlistAtom: atom(() => ({ mutate: mockRemove, isPending: false })),
  };
});

beforeEach(() => {
  mockIsAuthenticated = true;
  mockWishlist = [];
});

it("offers a plus that adds the trail to the wishlist", async () => {
  await renderWithProviders(<AddToUserWishlist trailIdentifier="trail-1" />);

  expect(screen.getByTestId("icon-add")).toBeOnTheScreen();
  await user.press(screen.getByText("Vill gå"));

  expect(mockAdd).toHaveBeenCalledWith("trail-1", expect.anything());
});

it("offers a check that removes the trail from the wishlist", async () => {
  mockWishlist = [{ identifier: "trail-1" }];
  await renderWithProviders(<AddToUserWishlist trailIdentifier="trail-1" />);

  expect(screen.getByTestId("icon-check")).toBeOnTheScreen();
  await user.press(screen.getByText("Vill gå"));

  expect(mockRemove).toHaveBeenCalledWith("trail-1", expect.anything());
});

it("names the wishlist when it asks for a sign-in", async () => {
  mockIsAuthenticated = false;
  await renderWithProviders(<AddToUserWishlist trailIdentifier="trail-1" />);
  await user.press(screen.getByText("Vill gå"));

  expect(screen.getByText("Du behöver vara inloggad för att spara promenader.")).toBeOnTheScreen();
});
