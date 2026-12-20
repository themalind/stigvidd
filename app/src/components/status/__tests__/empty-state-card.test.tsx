// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import EmptyStateCard from "@/components/status/empty-state-card";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent } from "@testing-library/react-native";

const user = userEvent.setup();

function show(props: Partial<React.ComponentProps<typeof EmptyStateCard>> = {}) {
  return renderWithProviders(
    <EmptyStateCard
      icon="star"
      titleKey="emptyState.wishlist.title"
      bodyKey="emptyState.wishlist.body"
      stepKeys={["emptyState.wishlist.open", "emptyState.wishlist.tap"]}
      {...props}
    />,
  );
}

it("explains the list and numbers the steps", async () => {
  await show();

  expect(screen.getByRole("header", { name: "Spara leder du vill gå" })).toBeOnTheScreen();
  expect(screen.getByText(/^Samla leder du blir nyfiken på/)).toBeOnTheScreen();
  expect(screen.getByText("1")).toBeOnTheScreen();
  expect(screen.getByText("Öppna en led som lockar.")).toBeOnTheScreen();
  expect(screen.getByText("2")).toBeOnTheScreen();
  expect(screen.queryByText("3")).not.toBeOnTheScreen();
});

it("sets a button's name in bold instead of showing the markup", async () => {
  await show();

  expect(screen.getByText("Vill gå")).toHaveStyle({ fontFamily: "Inter_600SemiBold" });
  expect(screen.queryByText(/<b>/)).not.toBeOnTheScreen();
});

it("has a button only when there is somewhere to go", async () => {
  const onPress = jest.fn();
  const { unmount } = await show();
  expect(screen.queryByRole("button")).not.toBeOnTheScreen();
  await unmount();

  await show({ action: { labelKey: "emptyState.findTrails", onPress } });
  await user.press(screen.getByRole("button", { name: "Hitta leder" }));

  expect(onPress).toHaveBeenCalledTimes(1);
});
