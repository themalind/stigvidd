// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { titleTexts } from "@/constants/achievement-titles";

// keep-comment: every title in the server's AchievementTitles, with any area
const SERVER_TITLES = [
  ...[1, 50, 250, 1000, 2000].map((km) => `distance.total.${km}`),
  "distance.journey",
  "trails.distinct.1",
  "trails.regular.3",
  "time.morning.1",
  "time.evening.1",
  "time.night",
  "weeks.4",
  "seasons.all",
  "holiday.midsummer",
  "holiday.christmas",
  "holiday.newyear",
  "oneshot.all",
  "oneshot.hard.xlong",
  "oneshot.extreme",
  "walks.walkedbyothers.1",
  "walks.published.1",
  "walks.authors.5",
  "walks.local.3",
  "area.complete.17",
];

it("has a name of its own for every title the server gives", () => {
  const names = SERVER_TITLES.map((key) => titleTexts(key)?.name);

  expect(names).not.toContain(undefined);
  expect(new Set(names).size).toBe(SERVER_TITLES.length);
});

it("does not know a title newer than the app", () => {
  expect(titleTexts("moon.walk")).toBeNull();
});
