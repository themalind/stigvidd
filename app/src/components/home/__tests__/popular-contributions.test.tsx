// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { trailCard } from "@/test/fixtures/trail";
import { getPopularContributedTrails } from "@/api/trails";
import { trailListSourceAtom } from "@/atoms/trail-list-atoms";
import PopularContributions, { HOME_CONTRIBUTION_LIMIT } from "@/components/home/popular-contributions";
import { settle } from "@/test/flush";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent } from "@testing-library/react-native";

const user = userEvent.setup();

const mockGetPopular = jest.mocked(getPopularContributedTrails);
jest.mock("@/api/trails");

const mockNavigate = jest.fn();
const mockOpenTabStart = jest.fn();
jest.mock("@/hooks/useOpenTabStart", () => ({ useOpenTabStart: () => mockOpenTabStart }));

jest.mock("expo-router", () => ({ router: { navigate: (...args: unknown[]) => mockNavigate(...args) } }));

function card(identifier: string, name: string, likeCount: number, submitterNickName: string | null) {
  return trailCard({
    identifier,
    name,
    trailLength: 7.2,
    classification: 2,
    contribution: { submitterNickName, publishedAt: "2026-09-02T10:00:00Z", likeCount },
  });
}

it("renders nothing while there are no published walks", async () => {
  mockGetPopular.mockResolvedValue([]);
  await renderWithProviders(<PopularContributions />);
  await settle();

  expect(screen.queryByTestId("home-popular-contributions")).not.toBeOnTheScreen();
});

it("lists the walks in the order the server ranked them, with likes and credit", async () => {
  mockGetPopular.mockResolvedValue([card("a", "Ljungåsen runt", 234, "Vandrarvennen"), card("b", "Viskan", 12, null)]);
  await renderWithProviders(<PopularContributions />);
  await screen.findByTestId("home-popular-contributions");

  const names = screen.getAllByText(/Ljungåsen runt|Viskan/).map((n) => n.props.children);
  expect(names).toEqual(["Ljungåsen runt", "Viskan"]);
  expect(screen.getByText("7,2 km · Vandrarvennen")).toBeOnTheScreen();
  expect(screen.getByText("7,2 km")).toBeOnTheScreen();
  expect(screen.getByText("234")).toBeOnTheScreen();
});

it("asks for the walks around the user's position and says they are nearby", async () => {
  mockGetPopular.mockResolvedValue([card("a", "Ljungåsen runt", 234, "Vandrarvennen")]);
  await renderWithProviders(<PopularContributions latitude={57.71} longitude={11.97} />);
  await screen.findByTestId("home-popular-contributions");

  expect(mockGetPopular).toHaveBeenCalledWith(57.71, 11.97);
  expect(screen.getByText("Delat av vandrare nära dig")).toBeOnTheScreen();
});

it("asks for the walks from the whole country without a position", async () => {
  mockGetPopular.mockResolvedValue([card("a", "Ljungåsen runt", 234, "Vandrarvennen")]);
  await renderWithProviders(<PopularContributions />);
  await screen.findByTestId("home-popular-contributions");

  expect(mockGetPopular.mock.calls).toEqual([[]]);
  expect(screen.getByText("Delat av andra vandrare")).toBeOnTheScreen();
});

it("falls back to the whole country when no walk is nearby", async () => {
  mockGetPopular.mockImplementation((latitude?: number) =>
    Promise.resolve(latitude === undefined ? [card("k", "Kirunaslingan", 3, null)] : []),
  );
  await renderWithProviders(<PopularContributions latitude={57.71} longitude={11.97} />);
  await screen.findByTestId("home-popular-contributions");

  expect(mockGetPopular.mock.calls).toEqual([[57.71, 11.97], []]);
  expect(screen.getByText("Kirunaslingan")).toBeOnTheScreen();
  expect(screen.getByText("Delat av andra vandrare")).toBeOnTheScreen();
});

it("asks only once when walks are nearby", async () => {
  mockGetPopular.mockResolvedValue([card("a", "Ljungåsen runt", 234, "Vandrarvennen")]);
  await renderWithProviders(<PopularContributions latitude={57.71} longitude={11.97} />);
  await screen.findByTestId("home-popular-contributions");
  await settle();

  expect(mockGetPopular).toHaveBeenCalledTimes(1);
});

it("waits while the position is still resolving", async () => {
  mockGetPopular.mockResolvedValue([card("a", "Ljungåsen runt", 234, "Vandrarvennen")]);
  await renderWithProviders(<PopularContributions enabled={false} />);
  await settle();

  expect(mockGetPopular).not.toHaveBeenCalled();
});

it("explains what a user walk is from the info button by the title", async () => {
  mockGetPopular.mockResolvedValue([card("a", "Ljungåsen runt", 234, "Vandrarvennen")]);
  await renderWithProviders(<PopularContributions />);
  await screen.findByTestId("home-popular-contributions");

  await user.press(screen.getByRole("button", { name: "Om användarpromenader" }));

  expect(screen.getByText("Om användarpromenader")).toBeOnTheScreen();
  expect(mockNavigate).not.toHaveBeenCalled();
});

it("shows at most five walks, so the home screen keeps its height", async () => {
  mockGetPopular.mockResolvedValue(Array.from({ length: 8 }, (_, i) => card(`w${i}`, `Promenad ${i}`, 8 - i, null)));
  await renderWithProviders(<PopularContributions />);
  await screen.findByTestId("home-popular-contributions");

  expect(screen.getAllByTestId(/^home-contribution-w/)).toHaveLength(HOME_CONTRIBUTION_LIMIT);
  expect(screen.queryByTestId("home-contribution-w5")).not.toBeOnTheScreen();
});

it("opens the trail list on the walks from show all", async () => {
  mockGetPopular.mockResolvedValue([card("a", "Ljungåsen runt", 3, null)]);
  const { store } = await renderWithProviders(<PopularContributions />);
  await screen.findByTestId("home-contributions-see-all");

  await user.press(screen.getByRole("link", { name: "Visa alla" }));

  expect(store.get(trailListSourceAtom)).toBe("contributions");
  expect(mockOpenTabStart).toHaveBeenCalledWith("/(tabs)/trails");
});

it("opens the trail in the home stack", async () => {
  mockGetPopular.mockResolvedValue([card("a", "Ljungåsen runt", 3, "Vandrarvennen")]);
  await renderWithProviders(<PopularContributions />);
  await screen.findByTestId("home-contribution-a");

  await user.press(screen.getByRole("button", { name: "Ljungåsen runt 7,2 km · Vandrarvennen 3" }));

  expect(mockNavigate).toHaveBeenCalledWith({
    pathname: "/(tabs)/(home)/trail/[identifier]",
    params: { identifier: "a" },
  });
});
