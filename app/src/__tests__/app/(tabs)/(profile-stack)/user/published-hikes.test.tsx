// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { hike, hikeSubmission } from "@/test/fixtures/hike";
import { getAllHikesByUserId } from "@/api/hikes";
import { getMyHikeSubmissions, withdrawHikeSubmission } from "@/api/hike-submissions";
import PublishedHikesScreen from "@/app/(tabs)/(profile-stack)/user/published-hikes";
import { HikeSubmission } from "@/data/types";
import { settle } from "@/test/flush";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent } from "@testing-library/react-native";

const user = userEvent.setup();

const mockGetSubmissions = jest.mocked(getMyHikeSubmissions);
const mockWithdraw = jest.mocked(withdrawHikeSubmission);
jest.mock("@/api/hike-submissions");

const mockGetHikes = jest.mocked(getAllHikesByUserId);
jest.mock("@/api/hikes");

const mockNavigate = jest.fn();
jest.mock("expo-router", () => ({
  router: { navigate: (...args: unknown[]) => mockNavigate(...args), back: jest.fn() },
  useRouter: () => ({ navigate: mockNavigate, back: jest.fn() }),
}));

jest.mock("@/components/auth/auth-provider", () => ({ useAuth: () => ({ isAuthenticated: true }) }));

jest.mock("@/atoms/user-atoms", () => {
  const { atom } = jest.requireActual("jotai");
  return { stigviddUserAtom: atom({ data: { identifier: "me" } }) };
});

beforeEach(() => {
  mockWithdraw.mockResolvedValue(undefined);
  mockGetHikes.mockResolvedValue([]);
});

async function show(items: HikeSubmission[]) {
  mockGetSubmissions.mockResolvedValue(items);
  const rendered = await renderWithProviders(<PublishedHikesScreen />);
  await screen.findByText("Mina publicerade promenader");
  await settle();
  return rendered;
}

it("shows each submission with its status, likes and the reason it was rejected", async () => {
  await show([
    hikeSubmission({
      identifier: "a",
      name: "Ljungåsen runt",
      status: "Approved",
      likeCount: 234,
      publishedTrailIdentifier: "t1",
    }),
    hikeSubmission({ identifier: "b", name: "Kvällsrunda", status: "Pending" }),
    hikeSubmission({ identifier: "c", name: "Till jobbet", status: "Rejected", rejectionReason: "Mest gata" }),
  ]);

  expect(screen.getByText("Publicerad")).toBeOnTheScreen();
  expect(screen.getByText("234")).toBeOnTheScreen();
  expect(screen.getByText("Väntar på granskning")).toBeOnTheScreen();
  expect(screen.getByText("Avslagen")).toBeOnTheScreen();
  expect(screen.getByText(/Mest gata/)).toBeOnTheScreen();
});

it("offers no withdraw on a published walk, which belongs to Stigvidd", async () => {
  await show([hikeSubmission({ identifier: "a", status: "Approved", publishedTrailIdentifier: "t1" })]);

  expect(screen.queryByTestId("submission-withdraw-a")).not.toBeOnTheScreen();
});

it("opens the published trail in the profile stack", async () => {
  await show([hikeSubmission({ name: "Ljungåsen runt", status: "Approved", publishedTrailIdentifier: "t1" })]);

  await user.press(screen.getByRole("button", { name: /Ljungåsen runt/ }));

  expect(mockNavigate).toHaveBeenCalledWith({
    pathname: "/(tabs)/(profile-stack)/trail/[identifier]",
    params: { identifier: "t1" },
  });
});

it("withdraws a pending submission after confirming", async () => {
  await show([hikeSubmission({ identifier: "b" })]);

  await user.press(screen.getByLabelText("Dra tillbaka"));
  expect(mockWithdraw).not.toHaveBeenCalled();

  await user.press(screen.getByText("Dra tillbaka"));

  expect(mockWithdraw).toHaveBeenCalledWith("b");
});

it("draws the walk's route when the submission has no photo", async () => {
  mockGetHikes.mockResolvedValue([hike({ identifier: "h1" })]);
  await show([hikeSubmission({ identifier: "b", sourceHikeIdentifier: "h1" })]);
  expect(await screen.findByTestId("submission-route-b")).toBeOnTheScreen();
  expect(screen.queryByTestId("route-thumbnail-fallback", { includeHiddenElements: true })).not.toBeOnTheScreen();
});

it("falls back to an icon when the walk behind the submission is gone", async () => {
  mockGetHikes.mockResolvedValue([hike({ identifier: "other-hike" })]);
  await show([hikeSubmission({ identifier: "b", sourceHikeIdentifier: "deleted-hike" })]);
  await settle();

  expect(screen.getByTestId("submission-route-b")).toBeOnTheScreen();
  expect(screen.getByTestId("route-thumbnail-fallback", { includeHiddenElements: true })).toBeOnTheScreen();
});

it("offers a way back and a retry when the published walks fail to load", async () => {
  mockGetSubmissions.mockRejectedValue(new Error("nätverket"));
  await renderWithProviders(<PublishedHikesScreen />);
  await screen.findByText("Försök igen");

  expect(screen.getByTestId("back-button")).toBeOnTheScreen();

  mockGetSubmissions.mockResolvedValue([hikeSubmission({ identifier: "b" })]);
  await user.press(screen.getByText("Försök igen"));
  await screen.findByTestId("submission-b");

  expect(screen.getByTestId("submission-b")).toBeOnTheScreen();
});

it("explains how to publish when there is nothing yet", async () => {
  await show([]);

  expect(screen.getByText("Dela en promenad med alla")).toBeOnTheScreen();

  await user.press(screen.getByRole("button", { name: "Mina egna promenader" }));
  expect(mockNavigate).toHaveBeenCalledWith("/(tabs)/(profile-stack)/user/my-hikes");
});
