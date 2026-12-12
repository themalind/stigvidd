// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { Hike } from "@/data/types";
import { flushUntil, settle } from "@/test/flush";
import { stubMeasureInWindow } from "@/test/measure";
import { renderWithProviders } from "@/test/render";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { Platform } from "react-native";
import MyHikesScreen from "@/app/(tabs)/(profile-stack)/user/my-hikes";

const mockGetHikes = jest.fn();
const mockNavigate = jest.fn();

jest.mock("@/api/hikes", () => ({
  getAllHikesByUserId: (...args: unknown[]) => mockGetHikes(...args),
}));

jest.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ isAuthenticated: true }) }));

jest.mock("@/atoms/user-atoms", () => {
  const { atom } = jest.requireActual("jotai");
  return { stigviddUserAtom: atom({ data: { identifier: "me" } }) };
});

jest.mock("expo-router", () => ({
  useRouter: () => ({ navigate: mockNavigate, back: jest.fn() }),
  router: { navigate: (...args: unknown[]) => mockNavigate(...args), back: jest.fn() },
}));

let measured: Awaited<ReturnType<typeof stubMeasureInWindow>>;

beforeAll(async () => {
  measured = await stubMeasureInWindow();
  Platform.OS = "android";
});

afterAll(() => {
  measured.restore();
  Platform.OS = "ios";
});

function hike(overrides: Partial<Hike> = {}): Hike {
  return {
    identifier: "hike-1",
    name: "Kvällspromenad",
    hikeLength: 4.2,
    duration: 5_400_000,
    createdBy: "me",
    createdAt: "2026-05-04T18:00:00Z",
    coordinates: JSON.stringify([
      { latitude: 57.72, longitude: 12.94 },
      { latitude: 57.73, longitude: 12.95 },
    ]),
    images: [],
    ...overrides,
  };
}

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
  await flushUntil(() => screen.queryByText("Kvällspromenad") ?? screen.queryByText("Inga sparade promenader"));
  return rendered;
}

async function search(query: string) {
  await fireEvent.press(screen.getByTestId("icon-search"));
  await fireEvent.changeText(screen.getByPlaceholderText("Sök bland promenader..."), query);
}

beforeEach(() => {
  jest.clearAllMocks();
  mockGetHikes.mockResolvedValue(HIKES);
});

it("lists the walks with their length, time and date", async () => {
  await show();

  expect(screen.getByText("Kvällspromenad")).toBeTruthy();
  expect(screen.getByText("4.2 km")).toBeTruthy();
  expect(screen.getByText("01:30:00")).toBeTruthy();
  expect(screen.getByText("2026-05-04")).toBeTruthy();
});

it("fetches only the signed-in user's own walks", async () => {
  await show();

  expect(mockGetHikes).toHaveBeenCalledWith("me");
});

// Two empty states again: no walks recorded, and a search that hid them.
it("tells an empty list apart from a search that matched nothing", async () => {
  mockGetHikes.mockResolvedValue([]);
  const { unmount } = await show();
  expect(screen.getByText("Inga sparade promenader")).toBeTruthy();
  await unmount();

  mockGetHikes.mockResolvedValue(HIKES);
  await show();
  await search("finns inte");

  expect(screen.getByText("Inga promenader hittades")).toBeTruthy();
  expect(screen.getByText("Prova att ändra dina filter")).toBeTruthy();
});

it("hides the search and filter controls while there are no walks", async () => {
  mockGetHikes.mockResolvedValue([]);
  await show();

  expect(screen.queryByTestId("icon-search")).toBeNull();
  expect(screen.queryByTestId("icon-filter-list")).toBeNull();
});

it("searches the walks by name", async () => {
  await show();

  await search("morgon");

  expect(screen.getByText("Morgonrunda")).toBeTruthy();
  expect(screen.queryByText("Kvällspromenad")).toBeNull();
  expect(screen.getByText("Visar 1 av 2 promenader")).toBeTruthy();
});

// The banner sums the whole collection, and there is nothing to sum when it is empty.
it("keeps the summary banner off an empty list", async () => {
  const { unmount } = await show();
  expect(screen.getByText("Vandrat totalt")).toBeTruthy();
  await unmount();

  mockGetHikes.mockResolvedValue([]);
  await show();
  expect(screen.queryByText("Vandrat totalt")).toBeNull();
});

it("loads the walks again when the user retries after a failure", async () => {
  mockGetHikes.mockRejectedValueOnce(new Error("nätverket"));
  await renderWithProviders(<MyHikesScreen />);
  await flushUntil(() => screen.queryByText("Försök igen"));

  await fireEvent.press(screen.getByText("Försök igen"));
  await flushUntil(() => screen.queryByText("Kvällspromenad"));

  expect(screen.getByText("Morgonrunda")).toBeTruthy();
  expect(mockGetHikes).toHaveBeenCalledTimes(2);
});

it("keeps the way back on an iPhone when the walks fail to load", async () => {
  Platform.OS = "ios";
  mockGetHikes.mockRejectedValueOnce(new Error("nätverket"));
  await renderWithProviders(<MyHikesScreen />);
  await flushUntil(() => screen.queryByText("Försök igen"));

  const backButton = screen.queryByTestId("back-button");
  Platform.OS = "android";

  expect(backButton).toBeOnTheScreen();
});

it("opens the walk that was tapped", async () => {
  await show();

  await fireEvent.press(screen.getByText("Morgonrunda"));
  await settle();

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
  await flushUntil(() => screen.queryByText("Försök igen") ?? screen.queryByText("Något gick fel"));

  expect(screen.getByText("Kvällspromenad")).toBeTruthy();
  expect(screen.queryByText("Försök igen")).toBeNull();
});
