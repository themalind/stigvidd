// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { getTrailLike, likeTrail, unlikeTrail } from "@/api/trails";
import { snackbarAtom } from "@/atoms/snackbar-atoms";
import { popularContributionsQueryKey } from "@/hooks/trail/usePopularContributions";
import TrailContributionBar from "@/components/trail/trail-contribution-bar";
import { myHikeSubmissionsQueryKey } from "@/hooks/hike/useMyHikeSubmissions";
import { APP_THEMES } from "@/constants/theme";
import { settle } from "@/test/flush";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent, waitFor } from "@testing-library/react-native";

const user = userEvent.setup();

const mockGetLike = jest.mocked(getTrailLike);
const mockLike = jest.mocked(likeTrail);
const mockUnlike = jest.mocked(unlikeTrail);
jest.mock("@/api/trails");

let mockIsAuthenticated = true;
let mockUserId = "user-a";
jest.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({
    isAuthenticated: mockIsAuthenticated,
    user: mockIsAuthenticated ? { id: mockUserId, email: "", username: "" } : null,
  }),
}));

const contribution = { submitterNickName: "Vandrarvennen", publishedAt: "2026-09-02T10:00:00Z", likeCount: 234 };

function count() {
  return screen.getByTestId("trail-like-count").props.children;
}

function pressable() {
  return screen.getByTestId("trail-like").props.accessibilityState?.disabled === false;
}

beforeEach(() => {
  mockIsAuthenticated = true;
  mockUserId = "user-a";
  mockGetLike.mockResolvedValue({ likeCount: 234, likedByMe: false });
  mockLike.mockResolvedValue({ likeCount: 235, likedByMe: true });
  mockUnlike.mockResolvedValue({ likeCount: 234, likedByMe: false });
});

it("credits the submitter by nickname and shows the count", async () => {
  await renderWithProviders(<TrailContributionBar trailIdentifier="t1" contribution={contribution} />);

  expect(screen.getByText("Delad av Vandrarvennen")).toBeOnTheScreen();
  expect(count()).toBe(234);
});

it("leaves out the credit when the submitter is not named", async () => {
  await renderWithProviders(
    <TrailContributionBar trailIdentifier="t1" contribution={{ ...contribution, submitterNickName: null }} />,
  );

  expect(screen.queryByText(/Delad av/)).not.toBeOnTheScreen();
  expect(screen.getByText("Användarpromenad")).toBeOnTheScreen();
});

it("explains what a user walk is from the info button", async () => {
  await renderWithProviders(<TrailContributionBar trailIdentifier="t1" contribution={contribution} />);

  await user.press(screen.getByRole("button", { name: "Om användarpromenader" }));

  expect(screen.getByText("Om användarpromenader")).toBeOnTheScreen();
  expect(mockLike).not.toHaveBeenCalled();
});

it("likes and then unlikes", async () => {
  await renderWithProviders(<TrailContributionBar trailIdentifier="t1" contribution={contribution} />);
  await waitFor(() => expect(pressable()).toBe(true));

  await user.press(screen.getByRole("button", { name: "Gilla" }));
  await waitFor(() => expect(count()).toBe(235));

  expect(mockLike).toHaveBeenCalledWith("t1");

  await user.press(screen.getByRole("button", { name: "Du gillar den här" }));
  await waitFor(() => expect(count()).toBe(234));

  expect(mockUnlike).toHaveBeenCalledWith("t1");
});

it("cannot be pressed before the user's own like has loaded", async () => {
  mockGetLike.mockReturnValue(new Promise(() => {}));
  await renderWithProviders(<TrailContributionBar trailIdentifier="t1" contribution={contribution} />);
  await settle();

  await user.press(screen.getByRole("button", { name: "Gilla" }));

  expect(mockLike).not.toHaveBeenCalled();
  expect(mockUnlike).not.toHaveBeenCalled();
});

it("unlikes a trail the user had already liked", async () => {
  mockGetLike.mockResolvedValue({ likeCount: 235, likedByMe: true });
  await renderWithProviders(<TrailContributionBar trailIdentifier="t1" contribution={contribution} />);
  await waitFor(() => expect(pressable()).toBe(true));

  await user.press(screen.getByRole("button", { name: "Du gillar den här" }));
  await waitFor(() => expect(mockUnlike).toHaveBeenCalled());

  expect(mockUnlike).toHaveBeenCalledWith("t1");
  expect(mockLike).not.toHaveBeenCalled();
});

describe.each(APP_THEMES)("in the $id theme", ({ theme }) => {
  it("sits on the theme's surface with a primary edge, like the obstacle warning", async () => {
    await renderWithProviders(<TrailContributionBar trailIdentifier="t1" contribution={contribution} />, { theme });

    expect(screen.getByTestId("trail-contribution")).toHaveStyle({
      backgroundColor: theme.colors.surface,
      borderLeftColor: theme.colors.primary,
      borderLeftWidth: 4,
    });
  });

  it("draws the like without a frame in the theme's primary colour, unfilled once liked", async () => {
    await renderWithProviders(<TrailContributionBar trailIdentifier="t1" contribution={contribution} />, { theme });
    await waitFor(() => expect(pressable()).toBe(true));

    const ink = theme.colors.primary;
    expect(screen.getByTestId("trail-like")).not.toHaveStyle({ borderWidth: 1 });
    expect(screen.getByTestId("trail-like-count")).toHaveStyle({ color: ink });

    await user.press(screen.getByRole("button", { name: "Gilla" }));
    await waitFor(() => expect(count()).toBe(235));

    expect(screen.getByTestId("trail-like").props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByTestId("trail-like")).not.toHaveStyle({ backgroundColor: ink });
    expect(screen.getByTestId("trail-like-count")).toHaveStyle({ color: ink });
  });
});

it("asks again for another user rather than showing the previous user's like", async () => {
  mockGetLike.mockResolvedValue({ likeCount: 235, likedByMe: true });
  const { rerender } = await renderWithProviders(
    <TrailContributionBar trailIdentifier="t1" contribution={contribution} />,
  );
  await waitFor(() => expect(screen.getByTestId("trail-like").props.accessibilityState?.selected).toBe(true));

  mockUserId = "user-b";
  mockGetLike.mockResolvedValue({ likeCount: 235, likedByMe: false });
  await rerender(<TrailContributionBar trailIdentifier="t1" contribution={contribution} />);
  await waitFor(() => expect(mockGetLike.mock.calls.length).toBeGreaterThan(1));

  await waitFor(() => expect(screen.getByTestId("trail-like").props.accessibilityState?.selected).toBe(false));
});

it("rolls back and reports when the like fails", async () => {
  mockLike.mockRejectedValue(new Error("500"));
  const { store } = await renderWithProviders(
    <TrailContributionBar trailIdentifier="t1" contribution={contribution} />,
  );
  await waitFor(() => expect(pressable()).toBe(true));

  await user.press(screen.getByRole("button", { name: "Gilla" }));
  await waitFor(() => expect(store.get(snackbarAtom).visible).toBeTruthy());

  expect(count()).toBe(234);
  expect(store.get(snackbarAtom)).toMatchObject({ type: "error" });
});

it("asks a signed-out user to sign in instead of liking", async () => {
  mockIsAuthenticated = false;
  await renderWithProviders(<TrailContributionBar trailIdentifier="t1" contribution={contribution} />);
  await settle();

  await user.press(screen.getByRole("button", { name: "Gilla" }));

  expect(screen.getByText("Du behöver vara inloggad för att gilla en promenad.")).toBeOnTheScreen();
  expect(mockGetLike).not.toHaveBeenCalled();
  expect(mockLike).not.toHaveBeenCalled();
  expect(count()).toBe(234);
});

it("carries the new count to the trail page, the home cards and the user's own submissions", async () => {
  const { queryClient } = await renderWithProviders(
    <TrailContributionBar trailIdentifier="t1" contribution={contribution} />,
  );
  // keep-comment: the harness's gcTime 0 drops unobserved data, and Infinity schedules no timer
  for (const root of [["trail"], ["trails"], ["hikeSubmissions"]]) {
    queryClient.setQueryDefaults(root, { gcTime: Infinity });
  }
  queryClient.setQueryData(["trail", "t1"], { identifier: "t1", contribution });
  queryClient.setQueryData(["trail", "t2"], { identifier: "t2", contribution });
  queryClient.setQueryData(popularContributionsQueryKey(57.7, 12.9), [
    { identifier: "t1", contribution },
    { identifier: "t2", contribution },
  ]);
  queryClient.setQueryData(myHikeSubmissionsQueryKey("me"), [
    { identifier: "s1", publishedTrailIdentifier: "t1", likeCount: 234 },
    { identifier: "s2", publishedTrailIdentifier: "t2", likeCount: 234 },
  ]);
  await waitFor(() => expect(pressable()).toBe(true));

  await user.press(screen.getByRole("button", { name: "Gilla" }));
  await waitFor(() =>
    expect(queryClient.getQueryData(["trail", "t1"])).toMatchObject({ contribution: { likeCount: 235 } }),
  );

  expect(queryClient.getQueryData(["trail", "t2"])).toMatchObject({ contribution: { likeCount: 234 } });
  expect(queryClient.getQueryData(popularContributionsQueryKey(57.7, 12.9))).toMatchObject([
    { contribution: { likeCount: 235 } },
    { contribution: { likeCount: 234 } },
  ]);
  expect(queryClient.getQueryData(myHikeSubmissionsQueryKey("me"))).toMatchObject([
    { likeCount: 235 },
    { likeCount: 234 },
  ]);
});
