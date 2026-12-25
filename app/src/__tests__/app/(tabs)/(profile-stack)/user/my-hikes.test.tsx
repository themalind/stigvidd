// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { hike } from "@/test/fixtures/hike";
import { getAllHikesByUserId } from "@/api/hikes";
import { setPlatform } from "@/test/platform";
import { drainTimers } from "@/test/flush";
import { stubMeasureInWindow } from "@/test/measure";
import { renderWithProviders } from "@/test/render";
import { act, screen, userEvent } from "@testing-library/react-native";
import MyHikesScreen from "@/app/(tabs)/(profile-stack)/user/my-hikes";

const user = userEvent.setup();

const mockGetHikes = jest.mocked(getAllHikesByUserId);
const mockNavigate = jest.fn();

jest.mock("@/api/hikes");

jest.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ isAuthenticated: true }) }));

jest.mock("@/atoms/user-atoms", () => {
  const { atom } = jest.requireActual("jotai");
  return { stigviddUserAtom: atom({ data: { identifier: "me" } }) };
});

jest.mock("expo-router", () => ({
  useRouter: () => ({ navigate: mockNavigate, back: jest.fn() }),
  router: { navigate: (...args: unknown[]) => mockNavigate(...args), back: jest.fn() },
}));

const HIKES = [
  hike(),
  hike({
    identifier: "hike-2",
    name: "Morgonrunda",
    hikeLength: 9.5,
    duration: 3_600_000,
    createdAt: "2026-04-01T07:00:00Z",
  }),
];

async function show() {
  const rendered = await renderWithProviders(<MyHikesScreen />);
  await screen.findByText(/^(Kvällspromenad|Redo för din första promenad\?)$/);
  return rendered;
}

async function search(query: string) {
  await user.press(screen.getByRole("button", { name: "Sök" }));
  await user.type(screen.getByPlaceholderText("Sök bland promenader..."), query);
}

beforeEach(async () => {
  await stubMeasureInWindow();
  setPlatform("android");
  mockGetHikes.mockResolvedValue(HIKES);
});

it("lists the walks with their length, time and date", async () => {
  await show();

  expect(screen.getByText("Kvällspromenad")).toBeOnTheScreen();
  expect(screen.getByText("4.2 km")).toBeOnTheScreen();
  expect(screen.getByText("01:30:00")).toBeOnTheScreen();
  expect(screen.getByText("2026-05-04")).toBeOnTheScreen();
});

it("fetches only the signed-in user's own walks", async () => {
  await show();

  expect(mockGetHikes).toHaveBeenCalledWith("me");
});

// Two empty states again: no walks recorded, and a search that hid them.
it("tells an empty list apart from a search that matched nothing", async () => {
  mockGetHikes.mockResolvedValue([]);
  const { unmount } = await show();
  expect(screen.getByText("Redo för din första promenad?")).toBeOnTheScreen();
  await unmount();

  mockGetHikes.mockResolvedValue(HIKES);
  await show();
  await search("finns inte");

  expect(screen.getByText("Inga promenader hittades")).toBeOnTheScreen();
  expect(screen.getByText("Prova att ändra dina filter")).toBeOnTheScreen();
});

it("hides the search and filter controls while there are no walks", async () => {
  mockGetHikes.mockResolvedValue([]);
  await show();

  expect(screen.queryByTestId("icon-search")).not.toBeOnTheScreen();
  expect(screen.queryByTestId("icon-filter-list")).not.toBeOnTheScreen();
});

it("searches the walks by name", async () => {
  await show();

  await search("morgon");

  expect(screen.getByText("Morgonrunda")).toBeOnTheScreen();
  expect(screen.queryByText("Kvällspromenad")).not.toBeOnTheScreen();
  expect(screen.getByText("Visar 1 av 2 promenader")).toBeOnTheScreen();
});

// The banner sums the whole collection, and there is nothing to sum when it is empty.
it("keeps the summary banner off an empty list", async () => {
  const { unmount } = await show();
  expect(screen.getByText("Vandrat totalt")).toBeOnTheScreen();
  await unmount();

  mockGetHikes.mockResolvedValue([]);
  await show();
  expect(screen.queryByText("Vandrat totalt")).not.toBeOnTheScreen();
});

it("loads the walks again when the user retries after a failure", async () => {
  mockGetHikes.mockRejectedValueOnce(new Error("nätverket"));
  await renderWithProviders(<MyHikesScreen />);
  await screen.findByText("Försök igen");

  await user.press(screen.getByText("Försök igen"));
  await screen.findByText("Kvällspromenad");

  expect(screen.getByText("Morgonrunda")).toBeOnTheScreen();
  expect(mockGetHikes).toHaveBeenCalledTimes(2);
});

it("keeps the way back on an iPhone when the walks fail to load", async () => {
  setPlatform("ios");
  mockGetHikes.mockRejectedValueOnce(new Error("nätverket"));
  await renderWithProviders(<MyHikesScreen />);
  await screen.findByText("Försök igen");

  expect(screen.getByTestId("back-button")).toBeOnTheScreen();
});

it("opens the walk that was tapped", async () => {
  await show();

  await user.press(screen.getByText("Morgonrunda"));

  expect(mockNavigate).toHaveBeenCalledWith({
    pathname: "/(tabs)/(profile-stack)/hike/[identifier]",
    params: { identifier: "hike-2" },
  });
});

it("keeps the walks on screen when a later refetch fails", async () => {
  const { queryClient } = await show();
  mockGetHikes.mockRejectedValue(new TypeError("Network request failed"));
  await act(async () => {
    await queryClient.refetchQueries();
  });
  // Gives an error screen every tick it would need to replace the content. keep-comment: react-query notifies on a timer
  await drainTimers();

  expect(screen.getByText("Kvällspromenad")).toBeOnTheScreen();
  expect(screen.queryByText("Försök igen")).not.toBeOnTheScreen();
});

it("leads from an empty list to the recorder", async () => {
  mockGetHikes.mockResolvedValue([]);
  await show();

  await user.press(screen.getByRole("button", { name: "Spela in en promenad" }));

  expect(mockNavigate).toHaveBeenCalledWith("/(tabs)/(profile-stack)/user/create-hike");
});
