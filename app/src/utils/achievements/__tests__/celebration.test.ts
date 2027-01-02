// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { Achievement } from "@/data/types";
import { areaBadge, hiddenSecret, locked, milestone, MILESTONE_KM, unlocked } from "@/test/fixtures/achievement";
import { Badge, knownBadges } from "../badges";
import { levelClimb, milestoneWalk, nextCelebration } from "../celebration";

const FIRST_WALK = "2026-12-01T10:00:00Z";
const SECOND_WALK = "2026-12-02T10:00:00Z";

const keys = (badges: Badge[]) => badges.map((badge) => badge.key);
const weeks = (count: number) => unlocked(`weeks.${count}`, "weeks");
const ALL_WEEKS = knownBadges([4, 10, 26, 52].map((count) => locked(`weeks.${count}`, "weeks", 0, count)));

function celebrated(...unseen: Achievement[]) {
  return keys(nextCelebration(knownBadges(unseen)));
}

describe("nextCelebration", () => {
  it("takes one walk's badges at a time, the earliest walk first", () => {
    const first = [unlocked("hikes.count.1", "hikes-count", FIRST_WALK), unlocked("weeks.4", "weeks", FIRST_WALK)];

    expect(celebrated(...first, unlocked("weeks.10", "weeks", SECOND_WALK))).toEqual(["hikes.count.1", "weeks.4"]);
  });

  it("takes the badges that turning on gave by themselves, before a walk's", () => {
    const backdated = { ...unlocked("hikes.count.1", "hikes-count", FIRST_WALK), backdated: true };

    expect(celebrated(unlocked("weeks.4", "weeks", FIRST_WALK), backdated)).toEqual(["hikes.count.1"]);
  });

  it("has nothing to celebrate without unseen badges", () => {
    expect(celebrated()).toEqual([]);
  });
});

describe("levelClimb", () => {
  it("counts from the level before to the new one, and names the next", () => {
    const { steps, isUpgrade, isTop, next } = levelClimb(knownBadges([weeks(10)]), ALL_WEEKS);

    expect(keys(steps)).toEqual(["weeks.4", "weeks.10"]);
    expect([isUpgrade, isTop, next?.key]).toEqual([true, false, "weeks.26"]);
  });

  it("starts a family's first level at itself, as a new badge", () => {
    const { steps, isUpgrade } = levelClimb(knownBadges([weeks(4)]), ALL_WEEKS);

    expect(keys(steps)).toEqual(["weeks.4"]);
    expect(isUpgrade).toBe(false);
  });

  it("knows the top level, but calls a badge without levels no top", () => {
    const seasons = knownBadges([unlocked("seasons.all", "seasons-all")]);

    expect(levelClimb(knownBadges([weeks(52)]), ALL_WEEKS)).toMatchObject({ isTop: true, next: null });
    expect(levelClimb(seasons, seasons)).toMatchObject({ isTop: false, next: null });
  });

  it("celebrates an area by itself, not as a level of another area", () => {
    const gained = knownBadges([areaBadge(18, "Storsjön", { A: true }, SECOND_WALK)]);
    const all = [...knownBadges([areaBadge(17, "Rya åsar", { B: true }, FIRST_WALK)]), ...gained];

    const { steps, isUpgrade, isTop, next } = levelClimb(gained, all);

    expect(keys(steps)).toEqual(["area.complete.18"]);
    expect([isUpgrade, isTop, next]).toEqual([false, false, null]);
  });

  it("does not give away a next level that is secret", () => {
    const gained = knownBadges([{ ...unlocked("time.morning.1", "time-morning"), secret: true }]);
    const all = [...gained, ...knownBadges([hiddenSecret("time.morning.10", "time-morning")])];

    expect(levelClimb(gained, all)).toMatchObject({ isTop: false, next: null });
  });
});

describe("milestoneWalk", () => {
  const all = knownBadges(MILESTONE_KM.map(milestone));
  const passed = (km: number, kmTotalAtUnlock: number) => ({ ...milestone(km), kmTotalAtUnlock });

  it("walks from the milestone before the first new one to the total after the walk", () => {
    expect(milestoneWalk(knownBadges([passed(25, 53.2), passed(50, 53.2)]), all)).toEqual({
      fromKm: 10,
      totalKm: 53.2,
    });
  });

  it("walks from the start to the very first milestone", () => {
    expect(milestoneWalk(knownBadges([passed(1, 1.4)]), all)).toEqual({ fromKm: 0, totalKm: 1.4 });
  });

  it("is no walk for a badge that is no milestone", () => {
    expect(milestoneWalk(knownBadges([weeks(4)]), all)).toBeNull();
  });
});
