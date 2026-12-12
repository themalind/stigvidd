// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { snackbarAtom } from "@/atoms/snackbar-atoms";
import { renderWithProviders } from "@/test/render";
import { fireEvent, screen } from "@testing-library/react-native";
import WishlistScreen from "@/app/(tabs)/(profile-stack)/user/wishlist";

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

jest.mock("@/components/user/user-trail-collection", () => {
  const { Text } = jest.requireActual("react-native");
  const ReactActual = jest.requireActual("react");
  return {
    __esModule: true,
    default: ({ trails, onDelete }: { trails: unknown[]; onDelete: (id: string) => void }) =>
      ReactActual.createElement(Text, { testID: "collection", onPress: () => onDelete("t1") }, String(trails.length)),
  };
});

beforeEach(() => {
  jest.clearAllMocks();
  mockWishlistQuery = { data: [], isLoading: false, isError: false };
});

it("says when a trail could not be removed from the wishlist", async () => {
  mockRemove.mockImplementation((_id, { onError }) => onError(new Error("500")));
  const { store } = await renderWithProviders(<WishlistScreen />);

  await fireEvent.press(screen.getByTestId("collection"));

  expect(mockRemove).toHaveBeenCalledWith("t1", expect.anything());
  expect(store.get(snackbarAtom)).toMatchObject({ visible: true, type: "error" });
});

it("offers a way back and a retry when the wishlist fails to load", async () => {
  const refetch = jest.fn();
  mockWishlistQuery = { isLoading: false, isError: true, error: new Error("nätverket"), refetch };
  await renderWithProviders(<WishlistScreen />);

  expect(screen.getByTestId("back-button")).toBeTruthy();
  await fireEvent.press(screen.getByText("Försök igen"));

  expect(refetch).toHaveBeenCalledTimes(1);
  expect(screen.queryByTestId("collection")).toBeNull();
});

it("keeps the wishlist on screen when a later refetch fails", async () => {
  mockWishlistQuery = { data: [{}, {}], isLoading: false, isError: true, error: new Error("nätverket") };
  await renderWithProviders(<WishlistScreen />);

  expect(screen.getByTestId("collection")).toHaveTextContent("2");
  expect(screen.queryByText("Försök igen")).toBeNull();
});
