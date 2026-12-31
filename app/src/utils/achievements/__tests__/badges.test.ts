// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { Achievement } from "@/data/types";
import { defined } from "@/test/defined";
import { achievement, SERVER_CATALOG, hiddenSecret, locked, unlocked } from "@/test/fixtures/achievement";
import { Badge, badgeOverview, isHidden, isWeekCounted, knownBadges, previewBadges, progressShare } from "../badges";

const hikes = (count: number, current: number) => locked(`hikes.count.${count}`, "hikes-count", current, count);
const keys = (badges: Badge[]) => badges.map((badge) => badge.key);

function overview(...achievements: Achievement[]) {
  return badgeOverview(knownBadges(achievements));
}

function preview(count: number, ...achievements: Achievement[]) {
  return keys(previewBadges(knownBadges(achievements), count));
}

describe("isWeekCounted", () => {
  function counted(latestWeek: string | null, now: Date, key = "weeks.4", iconKey = "weeks") {
    const [badge] = knownBadges([achievement({ key, iconKey, progress: { current: 1, target: 4, latestWeek } })]);
    return isWeekCounted(defined(badge, "badge"), now);
  }

  it.each([
    { day: "the Monday", now: new Date(2026, 11, 28, 0, 0), expected: true },
    { day: "the Sunday, in the new year", now: new Date(2027, 0, 3, 23, 59), expected: true },
    { day: "the Monday after", now: new Date(2027, 0, 4, 0, 0), expected: false },
  ])("is $expected on $day", ({ now, expected }) => {
    expect(counted("2026-12-28", now)).toBe(expected);
  });

  it("is false before the first week", () => {
    expect(counted(null, new Date(2026, 11, 28))).toBe(false);
  });

  it("is null for a badge that takes no weeks", () => {
    expect(counted(null, new Date(2026, 11, 28), "seasons.all", "seasons-all")).toBeNull();
  });
});

describe("knownBadges", () => {
  it("knows every badge in the server's catalog", () => {
    const all = Object.entries(SERVER_CATALOG).flatMap(([iconKey, family]) =>
      family.map((key) => achievement({ key, iconKey })),
    );

    expect(knownBadges(all)).toHaveLength(all.length);
  });

  it("leaves out a badge whose family or icon this version does not have", () => {
    const badges = knownBadges([
      unlocked("adventure.picky", "weeks"),
      unlocked("weeks.4", "adventure-picky"),
      unlocked("weeks.10", "toString"),
      unlocked("weeks.26", "weeks"),
    ]);

    expect(keys(badges)).toEqual(["weeks.26"]);
  });

  it("reads the level from the key, and 1 when it has none", () => {
    const badges = knownBadges([unlocked("weeks.26", "weeks"), unlocked("seasons.all", "seasons-all")]);

    expect(badges.map((badge) => badge.level)).toEqual([26, 1]);
  });
});

it("hides a secret badge until it is found, with or without progress", () => {
  const withProgress = { ...hiddenSecret("time.night", "time-night"), progress: { current: 0, target: 1 } };
  const found = { ...unlocked("time.night", "time-night"), secret: true };

  expect(knownBadges([hiddenSecret("time.night", "time-night"), withProgress, found]).map(isHidden)).toEqual([
    true,
    true,
    false,
  ]);
});

it("measures progress from 0 to 1, never past the target", () => {
  const badges = knownBadges([hikes(10, 4), hikes(5, 9), unlocked("weeks.4", "weeks"), hikes(1, 0)]);

  expect(badges.map(progressShare)).toEqual([0.4, 1, 1, 0]);
});

describe("badgeOverview", () => {
  it("counts every known badge, secret and ladder ones too", () => {
    const { unlockedCount, total } = overview(
      unlocked("distance.total.1", "distance-total"),
      unlocked("hikes.count.1", "hikes-count"),
      hiddenSecret("time.night", "time-night"),
      unlocked("adventure.picky", "adventure-picky"),
    );

    expect([unlockedCount, total]).toEqual([2, 3]);
  });

  it("shows only the next level of a family, and the closest family first", () => {
    const { upcoming } = overview(
      locked("time.morning.10", "time-morning", 0, 10),
      locked("time.morning.1", "time-morning", 0, 1),
      locked("time.evening.10", "time-evening", 3, 10),
    );

    expect(keys(upcoming)).toEqual(["time.evening.10", "time.morning.1"]);
  });

  it("shows every locked level of a secret badge, not only the next", () => {
    const { secret } = overview(
      hiddenSecret("time.morning.1", "time-morning"),
      hiddenSecret("time.morning.10", "time-morning"),
    );

    expect(keys(secret.upcoming)).toEqual(["time.morning.1", "time.morning.10"]);
  });

  it("shows the unlocked badges newest first", () => {
    const overviewed = overview(
      unlocked("distance.journey", "distance-journey", "2026-11-01T10:00:00Z"),
      unlocked("seasons.all", "seasons-all", "2026-12-01T10:00:00Z"),
    );

    expect(keys(overviewed.unlocked)).toEqual(["seasons.all", "distance.journey"]);
  });

  it("keeps the ladders apart, with all their levels in order", () => {
    const {
      ladders,
      unlocked: single,
      upcoming,
    } = overview(
      locked("distance.total.5", "distance-total", 2, 5),
      unlocked("distance.total.1", "distance-total"),
      locked("distance.journey", "distance-journey", 2, 2863),
    );

    expect(ladders.map((ladder) => keys(ladder.badges))).toEqual([["distance.total.1", "distance.total.5"]]);
    expect(single).toEqual([]);
    expect(keys(upcoming)).toEqual(["distance.journey"]);
  });

  it("keeps the secret badges to themselves", () => {
    const {
      secret,
      unlocked: single,
      upcoming,
    } = overview(
      { ...unlocked("time.morning.1", "time-morning"), secret: true },
      hiddenSecret("time.morning.10", "time-morning"),
      hiddenSecret("time.night", "time-night"),
    );

    expect([secret.unlockedCount, secret.total]).toEqual([1, 3]);
    expect(keys(secret.unlocked)).toEqual(["time.morning.1"]);
    expect(keys(secret.upcoming)).toEqual(["time.morning.10", "time.night"]);
    expect([...single, ...upcoming]).toEqual([]);
  });
});

describe("previewBadges", () => {
  const twoAhead = [hikes(10, 7), locked("weeks.4", "weeks", 3, 4)];

  it("shows a family's highest unlocked level, and leaves room for two to walk towards", () => {
    const shown = preview(
      4,
      unlocked("hikes.count.1", "hikes-count", "2026-11-01T10:00:00Z"),
      unlocked("hikes.count.5", "hikes-count", "2026-12-01T10:00:00Z"),
      unlocked("distance.total.1", "distance-total", "2026-12-02T10:00:00Z"),
      unlocked("distance.longest.1", "distance-longest", "2026-10-01T10:00:00Z"),
      ...twoAhead,
    );

    expect(shown).toEqual(["distance.total.1", "hikes.count.5", "weeks.4", "hikes.count.10"]);
  });

  it("shows the locked ones when nothing is unlocked yet, but no secret", () => {
    expect(preview(4, hiddenSecret("time.night", "time-night"), ...twoAhead)).toEqual(["weeks.4", "hikes.count.10"]);
  });
});
