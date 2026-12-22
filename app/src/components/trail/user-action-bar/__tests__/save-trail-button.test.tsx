// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { ApiError } from "@/api/core/api-error";
import { snackbarAtom } from "@/atoms/snackbar-atoms";
import SaveTrailButton from "@/components/trail/user-action-bar/save-trail-button";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent } from "@testing-library/react-native";

const user = userEvent.setup();

let mockIsAuthenticated = true;
jest.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ isAuthenticated: mockIsAuthenticated }),
}));

const SAVED = [{ identifier: "trail-1" }];
const add = jest.fn();
const remove = jest.fn();

async function show({ savedTrails = [] as { identifier: string }[], addPending = false, removePending = false } = {}) {
  const rendered = await renderWithProviders(
    <SaveTrailButton
      trailIdentifier="trail-1"
      savedTrails={savedTrails}
      add={{ mutate: add, isPending: addPending }}
      remove={{ mutate: remove, isPending: removePending }}
      label="Spara"
      savedIcon="check"
      unsavedIcon="add"
      signInMessage="Logga in för att spara"
      testID="save-button"
    />,
  );
  return { ...rendered, press: () => user.press(screen.getByText("Spara")) };
}

beforeEach(() => {
  jest.resetAllMocks();
  mockIsAuthenticated = true;
});

it("shows the saved icon only when this trail is on the list", async () => {
  await show({ savedTrails: SAVED });

  expect(screen.getByTestId("icon-check")).toBeOnTheScreen();
});

it("shows the unsaved icon when only another trail is on the list", async () => {
  await show({ savedTrails: [{ identifier: "trail-2" }] });

  expect(screen.getByTestId("icon-add")).toBeOnTheScreen();
});

it.each([
  ["saved", SAVED, true],
  ["not saved", [], false],
])("tells a screen reader that the trail is %s", async (_name, savedTrails, selected) => {
  await show({ savedTrails });

  expect(screen.getByTestId("save-button").props.accessibilityState).toMatchObject({ selected });
});

it("adds a trail that is not on the list", async () => {
  const { press } = await show();
  expect(screen.queryByText("Logga in för att spara")).not.toBeOnTheScreen();
  await press();

  expect(add).toHaveBeenCalledWith("trail-1", expect.anything());
  expect(remove).not.toHaveBeenCalled();
  expect(screen.queryByText("Logga in för att spara")).not.toBeOnTheScreen();
});

it("removes a trail that is on the list", async () => {
  const { press } = await show({ savedTrails: SAVED });
  await press();

  expect(remove).toHaveBeenCalledWith("trail-1", expect.anything());
  expect(add).not.toHaveBeenCalled();
});

it("asks a signed-out user to sign in instead of saving", async () => {
  mockIsAuthenticated = false;
  const { press } = await show();
  await press();

  expect(screen.getByText("Logga in för att spara")).toBeOnTheScreen();
  expect(add).not.toHaveBeenCalled();
});

it.each([{ addPending: true }, { removePending: true }])(
  "takes no press while a change is sent: %p",
  async (pending) => {
    const { press } = await show(pending);
    await press();

    expect(add).not.toHaveBeenCalled();
  },
);

it("warns rather than errors when the trail was already on the list", async () => {
  add.mockImplementation((_id, { onError }) => onError(new ApiError("HTTP error: addToUserWishlist: 409", 409)));
  const { press, store } = await show();
  await press();

  expect(store.get(snackbarAtom)).toMatchObject({
    visible: true,
    type: "warning",
    message: "Leden finns redan i listan!",
  });
});

it.each([
  ["adding", add, []],
  ["removing", remove, SAVED],
])("says that %s failed, without the technical text", async (_name, mutate, savedTrails) => {
  mutate.mockImplementation((_id, { onError }) => onError(new ApiError("HTTP error: 500", 500)));
  const { press, store } = await show({ savedTrails });
  await press();

  expect(store.get(snackbarAtom)).toMatchObject({ visible: true, type: "error", message: "Ett fel uppstod" });
});
