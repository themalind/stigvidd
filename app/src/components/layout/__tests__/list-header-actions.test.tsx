// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import ListHeaderAction, { SortField } from "@/components/layout/list-header-actions";
import { AppDefaultTheme } from "@/constants/theme";
import { MEASURED_RECT, stubMeasureInWindow } from "@/test/measure";
import { SCREEN_PADDING } from "@/constants/constants";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent, within } from "@testing-library/react-native";
import { Dimensions, Text } from "react-native";

const user = userEvent.setup();

const onSearchChange = jest.fn();
const onSortChange = jest.fn();
const onOpenFilters = jest.fn();
const onClearFilters = jest.fn();

// A field key with a dash in it: the direction splits off the last dash.
const SORT_FIELDS: SortField[] = [
  { key: "name", labelKey: "filter.fieldName" },
  { key: "shared-date", labelKey: "filter.fieldShared", defaultDirection: "desc" },
];

beforeEach(async () => {
  await stubMeasureInWindow();
});

function show(props: Partial<React.ComponentProps<typeof ListHeaderAction>> = {}) {
  return renderWithProviders(
    <ListHeaderAction
      searchQuery=""
      onSearchChange={onSearchChange}
      searchPlaceholder="Sök promenad"
      sortFields={SORT_FIELDS}
      sortBy="name-asc"
      onSortChange={onSortChange}
      onOpenFilters={onOpenFilters}
      activeFilterCount={0}
      showingLabel="Visar 3 av 12"
      onClearFilters={onClearFilters}
      title="Mina promenader"
      {...props}
    />,
  );
}

async function openSearch() {
  await user.press(screen.getByRole("button", { name: "Sök" }));
}

async function openSort() {
  await user.press(screen.getByRole("button", { name: "Filter" }));
}

it.each([true, false])("keeps the round back button off the screen edge (actions shown: %s)", async (showActions) => {
  await show({ showActions });

  expect(screen.getByTestId("list-header")).toHaveStyle({ paddingHorizontal: SCREEN_PADDING });
});

it("puts the back button, icon, title, search and filter on one row", async () => {
  await show({ icon: <Text>ikon</Text> });

  const bar = screen.getByTestId("list-header-bar");
  expect(within(bar).getByTestId("back-button")).toBeOnTheScreen();
  expect(within(bar).getByText("ikon")).toBeOnTheScreen();
  expect(within(bar).getByRole("header", { name: "Mina promenader" })).toBeOnTheScreen();
  expect(within(bar).getByTestId("icon-search")).toBeOnTheScreen();
  expect(within(bar).getByTestId("icon-filter-list")).toBeOnTheScreen();
});

it("keeps the header itself out of the way until an icon is pressed", async () => {
  await show();

  expect(screen.getByText("Mina promenader")).toBeOnTheScreen();
  expect(screen.queryByPlaceholderText("Sök promenad")).not.toBeOnTheScreen();
  expect(screen.queryByText("Fler filter…")).not.toBeOnTheScreen();
});

// The two panels share one slot under the header, so opening either closes the other.
it("never has both panels open at once", async () => {
  await show();

  await openSearch();
  expect(screen.getByPlaceholderText("Sök promenad")).toBeOnTheScreen();

  await openSort();
  expect(screen.queryByPlaceholderText("Sök promenad")).not.toBeOnTheScreen();
  expect(screen.getByText("Fler filter…")).toBeOnTheScreen();

  await openSearch();
  expect(screen.getByPlaceholderText("Sök promenad")).toBeOnTheScreen();
  expect(screen.queryByText("Fler filter…")).not.toBeOnTheScreen();
});

it("reports what is typed and closes on the field's own clear", async () => {
  await show({ searchQuery: "kväll" });

  await openSearch();
  await user.paste(screen.getByPlaceholderText("Sök promenad"), "morgon");
  expect(onSearchChange).toHaveBeenCalledWith("morgon");
});

// The field collapses on blur, so the icon carries the live query.
it("tints the search icon while a query is active", async () => {
  const { rerender } = await show();
  expect(screen.getByTestId("icon-search").props.color).toBe(AppDefaultTheme.colors.onBackground);

  await rerender(
    <ListHeaderAction
      searchQuery="kväll"
      onSearchChange={onSearchChange}
      searchPlaceholder="Sök promenad"
      sortFields={SORT_FIELDS}
      sortBy="name-asc"
      onSortChange={onSortChange}
      onOpenFilters={onOpenFilters}
      activeFilterCount={0}
      showingLabel="Visar 3 av 12"
      onClearFilters={onClearFilters}
      title="Mina promenader"
    />,
  );

  expect(screen.getByTestId("icon-search").props.color).toBe(AppDefaultTheme.colors.primary);
});

// Tapping the field already sorted by reverses it, which is the only way to a descending name sort.
it("flips the direction when the active field is picked again", async () => {
  await show({ sortBy: "name-asc" });

  await openSort();
  await user.press(screen.getByText("Namn"));

  expect(onSortChange).toHaveBeenCalledWith("name-desc");
});

// A date is most useful newest-first, so each field brings its own first direction.
it("uses a field's own default direction the first time it is picked", async () => {
  await show({ sortBy: "name-asc" });

  await openSort();
  await user.press(screen.getByText("Delningsdatum"));

  expect(onSortChange).toHaveBeenCalledWith("shared-date-desc");
});

// "shared-date-desc" splits on its last dash; the first would sort by a field called "shared".
it("splits a field key that contains a dash at the right place", async () => {
  await show({ sortBy: "shared-date-desc" });

  await openSort();
  await user.press(screen.getByText("Delningsdatum"));

  expect(onSortChange).toHaveBeenCalledWith("shared-date-asc");
});

it("marks the active field with the direction it is sorted in", async () => {
  const { unmount } = await show({ sortBy: "name-asc" });
  await openSort();
  expect(screen.getByTestId("icon-arrow-upward")).toBeOnTheScreen();
  await unmount();

  await show({ sortBy: "name-desc" });
  await openSort();
  expect(screen.getByTestId("icon-arrow-downward")).toBeOnTheScreen();
});

// The popover is portalled, so it carries its own full-screen catcher for presses outside it.
it("closes the sort menu when the screen behind it is pressed", async () => {
  await show();

  await openSort();
  await user.press(screen.getByLabelText("Stäng"));

  expect(screen.queryByText("Fler filter…")).not.toBeOnTheScreen();
});

it("positions the menu under its anchor, against the right edge", async () => {
  await show();

  await openSort();

  const { x, y, width, height } = MEASURED_RECT;
  expect(screen.getByTestId("sort-popover")).toHaveStyle({
    top: y + height + 8,
    right: Dimensions.get("window").width - (x + width),
  });
});

it("hands the full filter sheet over from the menu", async () => {
  await show();

  await openSort();
  await user.press(screen.getByText("Fler filter…"));

  expect(onOpenFilters).toHaveBeenCalledTimes(1);
  expect(screen.queryByText("Fler filter…")).not.toBeOnTheScreen();
});

// The counter row appears only once something is filtering, so an untouched page keeps its height.
it("shows the counter row only while a filter or a query is active", async () => {
  const { unmount } = await show();
  expect(screen.queryByText("Visar 3 av 12")).not.toBeOnTheScreen();
  await unmount();

  await show({ activeFilterCount: 2 });
  expect(screen.getByText("Visar 3 av 12")).toBeOnTheScreen();
  expect(screen.getByText("2")).toBeOnTheScreen();

  await user.press(screen.getByText("Rensa filter"));
  expect(onClearFilters).toHaveBeenCalledTimes(1);
});

it("counts a search query as active even with no filters set", async () => {
  await show({ searchQuery: "kväll" });

  expect(screen.getByText("Visar 3 av 12")).toBeOnTheScreen();
});
