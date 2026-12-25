// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { savedTrail } from "@/test/fixtures/trail";
import { setPlatform } from "@/test/platform";
import UserTrailCollection from "@/components/user/user-trail-collection";
import { getAllByType } from "@/test/composites";
import { defined } from "@/test/defined";
import { stubMeasureInWindow } from "@/test/measure";
import { renderWithProviders } from "@/test/render";
import { Slider as RangeSlider } from "@miblanchard/react-native-slider";
import { act, screen, userEvent } from "@testing-library/react-native";

const user = userEvent.setup();

const mockNavigate = jest.fn();
const mockUserLocation = jest.fn();

const mockOpenTabStart = jest.fn();
jest.mock("@/hooks/useOpenTabStart", () => ({ useOpenTabStart: () => mockOpenTabStart }));

jest.mock("expo-router", () => ({
  router: { navigate: (...args: unknown[]) => mockNavigate(...args), back: jest.fn() },
}));

jest.mock("@/hooks/location/useUserLocation", () => ({
  useRealUserLocation: () => mockUserLocation(),
}));

const onDelete = jest.fn();

const TRAILS = [
  savedTrail(),
  savedTrail({ identifier: "trail-2", name: "Sjöleden", city: "Göteborg", trailLength: 9.5, classification: 1 }),
];

function show(props: Partial<React.ComponentProps<typeof UserTrailCollection>> = {}) {
  return renderWithProviders(
    <UserTrailCollection
      title="Mina favoriter"
      emptyState={{
        icon: "cards-heart",
        titleKey: "emptyState.favorites.title",
        bodyKey: "emptyState.favorites.body",
        stepKeys: ["emptyState.favorites.open"],
      }}
      trails={TRAILS}
      onDelete={onDelete}
      {...props}
    />,
  );
}

async function search(query: string) {
  await user.press(screen.getByRole("button", { name: "Sök" }));
  await user.type(screen.getByPlaceholderText("Sök efter led eller ort..."), query);
}

beforeEach(async () => {
  await stubMeasureInWindow();
  setPlatform("android");
  mockUserLocation.mockReturnValue(null);
});

it("lists what is saved, with its city, length and difficulty", async () => {
  await show();

  expect(screen.getByText("Kvarnstigen")).toBeOnTheScreen();
  expect(screen.getByText("Borås")).toBeOnTheScreen();
  expect(screen.getByText("4.2 km")).toBeOnTheScreen();
  expect(screen.getByText("Medel")).toBeOnTheScreen();
});

it("lets a screen reader remove a trail from its card", async () => {
  await show();

  await user.accessibilityAction(screen.getByRole("button", { name: /Sjöleden/ }), "delete");

  expect(onDelete).toHaveBeenCalledWith("trail-2");
  expect(mockNavigate).not.toHaveBeenCalled();
});

it("opens the trail that was tapped", async () => {
  await show();

  await user.press(screen.getByText("Sjöleden"));

  expect(mockNavigate).toHaveBeenCalledWith({
    pathname: "/(tabs)/(profile-stack)/trail/[identifier]",
    params: { identifier: "trail-2" },
  });
});

// The cross sits inside the card's Pressable, and removing a trail must not also open it.
it("removes a trail without opening it", async () => {
  await show();

  await user.press(defined(screen.getAllByRole("button", { name: "Ta bort" })[0], "first cross"));

  expect(onDelete).toHaveBeenCalledWith("trail-1");
  expect(mockNavigate).not.toHaveBeenCalled();
});

// Two empty states: nothing saved yet, and a filter that hid everything.
it("tells an empty collection apart from a filter that matched nothing", async () => {
  const { unmount } = await show({ trails: [] });
  expect(screen.getByText("Samla dina favoriter")).toBeOnTheScreen();
  expect(screen.queryByText("Inga leder hittades")).not.toBeOnTheScreen();
  await unmount();

  await show();
  await search("finns inte");

  expect(screen.getByText("Inga leder hittades")).toBeOnTheScreen();
  expect(screen.getByText("Prova att ändra dina filter")).toBeOnTheScreen();
  expect(screen.queryByText("Samla dina favoriter")).not.toBeOnTheScreen();
});

it("leads from an empty collection to the trails", async () => {
  await show({ trails: [] });

  await user.press(screen.getByRole("button", { name: "Hitta leder" }));

  expect(mockOpenTabStart).toHaveBeenCalledWith("/(tabs)/trails");
});

it("hides the search and filter controls while nothing is saved", async () => {
  await show({ trails: [] });

  expect(screen.queryByTestId("icon-search")).not.toBeOnTheScreen();
  expect(screen.queryByTestId("icon-filter-list")).not.toBeOnTheScreen();
  expect(screen.queryByText("Tryck på en promenad för att se detaljer")).not.toBeOnTheScreen();
});

it("searches by name and by city", async () => {
  const { unmount } = await show();
  await search("sjö");
  expect(screen.getByText("Sjöleden")).toBeOnTheScreen();
  expect(screen.queryByText("Kvarnstigen")).not.toBeOnTheScreen();
  await unmount();

  await show();
  await search("borås");
  expect(screen.getByText("Kvarnstigen")).toBeOnTheScreen();
  expect(screen.queryByText("Sjöleden")).not.toBeOnTheScreen();
});

// The hint and the result counter share one line, and the counter wins while filtering.
it("gives the tap hint's slot to the result counter while filtering", async () => {
  await show();
  expect(screen.getByText(/Tryck på en promenad/)).toBeOnTheScreen();

  await search("sjö");

  expect(screen.queryByText(/Tryck på en promenad/)).not.toBeOnTheScreen();
  expect(screen.getByText("Visar 1 av 2 leder")).toBeOnTheScreen();
});

// Without a fix there is no distance, so neither the per-card line nor the sort field appears.
it("keeps distance out of it until the position is real", async () => {
  const { unmount } = await show();
  expect(screen.queryByText(/bort/)).not.toBeOnTheScreen();
  await user.press(screen.getByRole("button", { name: "Filter" }));
  expect(screen.queryByText("Avstånd")).not.toBeOnTheScreen();
  await unmount();

  mockUserLocation.mockReturnValue({ latitude: 57.72, longitude: 12.94 });
  await show();
  expect(screen.getAllByText(/bort/).length).toBeGreaterThan(0);
  await user.press(screen.getByRole("button", { name: "Filter" }));
  expect(screen.getByText("Avstånd")).toBeOnTheScreen();
});

// The badge counts choices, not keys: minLength and maxLength are one choice to the user.
it("counts a length range as a single filter", async () => {
  await show();
  expect(screen.queryByText("1")).not.toBeOnTheScreen();

  await user.press(screen.getByRole("button", { name: "Filter" }));
  await user.press(screen.getByText("Fler filter…"));
  await user.press(screen.getByText("Alla orter"));
  // The city also appears on the trail card behind the sheet; the row is the later one.
  await user.press(defined(screen.getAllByText("Borås").at(-1), "a Borås row"));

  const lengthSlider = getAllByType(RangeSlider).find((node) => node.props.maximumValue === 150);
  if (!lengthSlider) throw new Error("expected the length slider");
  await act(() => lengthSlider.props.onSlidingComplete([2, 6]));

  await user.press(screen.getByText("Klar"));

  expect(screen.getByText("2")).toBeOnTheScreen();
  expect(screen.getByText("Visar 1 av 2 leder")).toBeOnTheScreen();
});

it("shows no difficulty for a trail that has not been classified", async () => {
  await show({ trails: [savedTrail({ classification: 0 })] });

  expect(screen.getByText("Kvarnstigen")).toBeOnTheScreen();
  expect(screen.queryByText("Inte klassificerad")).not.toBeOnTheScreen();
});

// The API answers with an empty array rather than omitting the field.
it("draws no image for a trail whose image list is empty", async () => {
  await show({ trails: [savedTrail({ trailImages: [] })] });

  expect(screen.getByText("Kvarnstigen")).toBeOnTheScreen();
});
