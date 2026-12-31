// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { getFriends, searchUsers } from "@/api/friends";
import UserPicker from "@/components/user/user-picker";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent } from "@testing-library/react-native";

const user = userEvent.setup();

jest.mock("@/api/friends");

const mockGetFriends = jest.mocked(getFriends);
const mockSearchUsers = jest.mocked(searchUsers);

jest.mock("@/atoms/user-atoms", () => {
  const { atom } = jest.requireActual("jotai");
  return { stigviddUserAtom: atom({ data: { nickName: "me" } }) };
});

function picker(dropNickNames?: string[], enabled = false) {
  return (
    <UserPicker
      enabled={enabled}
      searchable
      initialSelected={["anna", "bo"]}
      dropNickNames={dropNickNames}
      onSubmit={jest.fn()}
      submitLabel={(count) => `Skicka ${count}`}
      submitIcon="send"
      emptyText="Inga vänner"
      limitText="Max"
    />
  );
}

it("takes a dropped name out of the selection when the list changes", async () => {
  const { rerender } = await renderWithProviders(picker());
  expect(screen.getByTestId("user-picker-chip-anna")).toBeOnTheScreen();

  await rerender(picker(["anna"]));

  expect(screen.queryByTestId("user-picker-chip-anna")).not.toBeOnTheScreen();
  expect(screen.getByTestId("user-picker-chip-bo")).toBeOnTheScreen();
});

it("drops a name that is already on the list when it opens", async () => {
  await renderWithProviders(picker(["bo"]));

  expect(screen.queryByTestId("user-picker-chip-bo")).not.toBeOnTheScreen();
  expect(screen.getByTestId("user-picker-chip-anna")).toBeOnTheScreen();
});

it("takes a name out of the selection with the cross on its chip", async () => {
  await renderWithProviders(picker());

  await user.press(screen.getByRole("button", { name: "Ta bort anna" }));

  expect(screen.queryByTestId("user-picker-chip-anna")).not.toBeOnTheScreen();
  expect(screen.getByTestId("user-picker-chip-bo")).toBeOnTheScreen();
});

it("keeps the selection when nothing is dropped", async () => {
  await renderWithProviders(picker([]));

  expect(screen.getByText("Skicka 2")).toBeOnTheScreen();
});

it("offers a retry rather than saying there are no friends when they fail to load", async () => {
  mockGetFriends.mockRejectedValueOnce(new Error("offline"));
  mockGetFriends.mockResolvedValueOnce([{ identifier: "id-cilla", nickName: "cilla" }]);
  await renderWithProviders(picker(undefined, true));

  expect(await screen.findByText("Kunde inte hämta vänner")).toBeOnTheScreen();
  expect(screen.queryByText("Inga vänner")).not.toBeOnTheScreen();

  await user.press(screen.getByRole("button", { name: "Försök igen" }));
  expect(await screen.findByTestId("user-picker-row-cilla")).toBeOnTheScreen();
});

it("says the search failed rather than that nobody was found", async () => {
  mockGetFriends.mockResolvedValue([]);
  mockSearchUsers.mockRejectedValue(new Error("offline"));
  await renderWithProviders(picker(undefined, true));

  await user.type(screen.getByTestId("user-picker-search"), "cilla");

  expect(await screen.findByText("Något gick fel vid sökning")).toBeOnTheScreen();
  expect(screen.queryByText("Inga användare hittades")).not.toBeOnTheScreen();
});

it("lets the submit button fill the width", async () => {
  await renderWithProviders(picker());

  expect(screen.getByTestId("user-picker-submit-container-outer-layer").parent).not.toHaveStyle({
    alignItems: "center",
  });
});
