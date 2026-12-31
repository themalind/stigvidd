// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { achievement, LONG_JOURNEY, milestone, MILESTONE_KM } from "@/test/fixtures/achievement";
import { APP_THEMES, AppDarkTheme, AppDefaultTheme } from "@/constants/theme";
import { renderWithProviders } from "@/test/render";
import { screen } from "@testing-library/react-native";
import OwnTrail from "../own-trail";
import { bandTrailColors, ownTrailColors } from "../own-trail-colors";

const MILESTONES = [...MILESTONE_KM.map(milestone), LONG_JOURNEY];
const UNLOCKED_AT = "2026-11-20T10:00:00Z";
const FLAGS = [
  achievement({ key: "hikes.count.25", iconKey: "hikes-count", unlockedAt: UNLOCKED_AT, kmTotalAtUnlock: 121 }),
  achievement({ key: "future.badge", iconKey: "not-in-this-app", unlockedAt: UNLOCKED_AT, kmTotalAtUnlock: 110 }),
];

function milestones() {
  return screen.queryAllByTestId(/^milestone-/).map((element) => String(element.props.testID));
}

it("shows three reached milestones and two ahead at 127 km, with the user's place", async () => {
  await renderWithProviders(<OwnTrail variant="full" totalKm={127.4} achievements={MILESTONES} />);

  expect(milestones()).toEqual([
    "milestone-50-reached",
    "milestone-75-reached",
    "milestone-100-reached",
    "milestone-150-ahead",
    "milestone-250-ahead",
  ]);
  expect(screen.getByTestId("own-trail-you")).toBeOnTheScreen();
  expect(screen.getByTestId("own-trail-you-label")).toBeOnTheScreen();
  expect(screen.getByLabelText("Din led: 127,4 km gått, nästa milstolpe vid 150 km")).toBeOnTheScreen();
});

it("starts with the first milestones ahead at 0 km", async () => {
  await renderWithProviders(<OwnTrail variant="full" totalKm={0} achievements={MILESTONES} />);

  expect(milestones()).toEqual([
    "milestone-1-ahead",
    "milestone-5-ahead",
    "milestone-10-ahead",
    "milestone-25-ahead",
    "milestone-50-ahead",
  ]);
});

it("has every milestone behind past the long journey", async () => {
  await renderWithProviders(<OwnTrail variant="full" totalKm={3000} achievements={MILESTONES} />);

  expect(milestones().every((id) => id.endsWith("-reached"))).toBe(true);
  expect(milestones()).toContain("milestone-2863-reached");
  expect(screen.getByLabelText("Din led: 3000 km gått, alla milstolpar passerade")).toBeOnTheScreen();
});

it("puts up a flag for a badge the app knows, and none for one it does not", async () => {
  await renderWithProviders(<OwnTrail variant="full" totalKm={127} achievements={[...MILESTONES, ...FLAGS]} />);

  expect(screen.getByTestId("flag-hikes.count.25")).toBeOnTheScreen();
  expect(screen.queryByTestId("flag-future.badge")).not.toBeOnTheScreen();
});

it("walks through forest early on and among mountains from 500 km", async () => {
  const { unmount } = await renderWithProviders(<OwnTrail variant="full" totalKm={127} achievements={MILESTONES} />);
  expect(screen.queryAllByTestId("scenery-tree").length).toBeGreaterThan(0);
  expect(screen.queryAllByTestId("scenery-mountain")).toHaveLength(0);
  await unmount();

  await renderWithProviders(<OwnTrail variant="full" totalKm={2000} achievements={MILESTONES} />);
  expect(screen.queryAllByTestId("scenery-mountain").length).toBeGreaterThan(0);
  expect(screen.queryAllByTestId("scenery-tree")).toHaveLength(0);
});

it("keeps the mini trail to two behind and one ahead, without flags, scenery or label", async () => {
  await renderWithProviders(<OwnTrail variant="mini" totalKm={127} achievements={[...MILESTONES, ...FLAGS]} />);

  expect(milestones()).toEqual(["milestone-75-reached", "milestone-100-reached", "milestone-150-ahead"]);
  expect(screen.queryByTestId("flag-hikes.count.25")).not.toBeOnTheScreen();
  expect(screen.queryAllByTestId(/^scenery-/)).toHaveLength(0);
  expect(screen.queryByTestId("own-trail-you-label")).not.toBeOnTheScreen();
});

it("walks on from an earlier total, ending with the new milestone reached and no label", async () => {
  await renderWithProviders(<OwnTrail variant="full" totalKm={151} fromKm={144.6} achievements={MILESTONES} />);

  expect(milestones()).toContain("milestone-150-reached");
  expect(screen.queryByTestId("own-trail-you-label")).not.toBeOnTheScreen();
});

it.each(APP_THEMES)("takes every colour from the theme $id", ({ theme }) => {
  const used = [ownTrailColors(theme), bandTrailColors(theme)].flatMap((colors) => Object.values(colors));

  expect(Object.values(theme.colors)).toEqual(expect.arrayContaining(used));
});

it("sits on the primary colour in light, on the surface with a primary accent in dark", () => {
  const light = ownTrailColors(AppDefaultTheme);
  const dark = ownTrailColors(AppDarkTheme);

  expect([light.background, light.walked]).toEqual([AppDefaultTheme.colors.primary, AppDefaultTheme.colors.tertiary]);
  expect([dark.background, dark.walked]).toEqual([AppDarkTheme.colors.surface, AppDarkTheme.colors.primary]);
});
