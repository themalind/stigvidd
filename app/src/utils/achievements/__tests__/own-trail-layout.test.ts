// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { Achievement } from "@/data/types";
import { flagsOf, milestonesOf, ownTrailLayout, TrailFlag } from "@/utils/achievements/own-trail-layout";

const LEVELS = [1, 5, 10, 25, 50, 75, 100, 150, 250, 500, 750, 1000, 1500, 2000];

function badge(overrides: Partial<Achievement>): Achievement {
  return {
    key: "x",
    iconKey: "x",
    secret: false,
    unlockedAt: null,
    kmTotalAtUnlock: null,
    backdated: false,
    progress: null,
    targetKm: null,
    ...overrides,
  };
}

const CATALOG = [
  badge({ key: "distance.journey", iconKey: "distance-journey", targetKm: 2863 }),
  ...LEVELS.map((km) => badge({ key: `distance.total.${km}`, iconKey: "distance-total", targetKm: km })),
  badge({ key: "hikes.count.1", iconKey: "hikes-count" }),
];
const MILESTONES = milestonesOf(CATALOG);
const FULL = { behind: 3, ahead: 2 };

function layout(totalKm: number, flags: TrailFlag[] = []) {
  return ownTrailLayout(totalKm, MILESTONES, flags, FULL);
}

function shown(totalKm: number) {
  return layout(totalKm).stops.map((stop) => stop.milestone.km);
}

describe("milestonesOf", () => {
  it("is the badges with a target km, in km order, with the journey marked", () => {
    expect(MILESTONES.map((m) => m.km)).toEqual([...LEVELS, 2863]);
    expect(MILESTONES.filter((m) => m.journey).map((m) => m.key)).toEqual(["distance.journey"]);
  });
});

describe("flagsOf", () => {
  it("is every other unlocked badge, at the total it was reached at", () => {
    const flags = flagsOf([
      badge({ key: "hikes.count.1", iconKey: "hikes-count", unlockedAt: "2026-11-20", kmTotalAtUnlock: 121 }),
      badge({ key: "weeks.4", iconKey: "weeks" }),
      badge({ key: "distance.total.1", targetKm: 1, unlockedAt: "2026-11-01", kmTotalAtUnlock: 1.2 }),
    ]);

    expect(flags).toEqual([{ key: "hikes.count.1", iconKey: "hikes-count", km: 121 }]);
  });
});

describe("ownTrailLayout", () => {
  it("stands at the start with nothing walked, the first milestones ahead", () => {
    const trail = layout(0);

    expect(trail.at(0)).toBe(0);
    expect(shown(0)).toEqual([1, 5, 10, 25, 50]);
    expect(trail.next?.km).toBe(1);
  });

  it("stands on the first milestone at 1 km", () => {
    const trail = layout(1);

    expect(trail.at(1)).toBeCloseTo(trail.stops[0]?.at ?? -1);
    expect(trail.at(1)).toBeCloseTo(0.2);
    expect(trail.next?.km).toBe(5);
  });

  it("at 127 km shows three reached milestones and two ahead, and stands just past halfway to 150", () => {
    const trail = layout(127);

    expect(shown(127)).toEqual([50, 75, 100, 150, 250]);
    expect(trail.at(127)).toBeCloseTo(0.6 + 0.2 * (27 / 50));
    expect(trail.next?.km).toBe(150);
  });

  it("at 2 000 km stands on the last level with the long journey's post ahead", () => {
    const trail = layout(2000);

    expect(shown(2000)).toEqual([750, 1000, 1500, 2000, 2863]);
    expect(trail.at(2000)).toBeCloseTo(0.8);
    expect(trail.next?.journey).toBe(true);
  });

  it("past the journey at 3 000 km stands at the end, with every milestone behind", () => {
    const trail = layout(3000);

    expect(shown(3000)).toEqual([750, 1000, 1500, 2000, 2863]);
    expect(trail.at(3000)).toBe(1);
    expect(trail.stops.every((stop) => stop.at < 1)).toBe(true);
    expect(trail.next).toBeNull();
  });

  it("puts a flag where its badge was unlocked, and leaves out one before the drawn stretch", () => {
    const flags = [
      { key: "areas.rya", iconKey: "area", km: 121 },
      { key: "hikes.count.1", iconKey: "hikes-count", km: 3 },
    ];

    const trail = layout(127, flags);

    expect(trail.flags).toEqual([{ ...flags[0], at: trail.at(121) }]);
    expect(trail.flags[0]?.at).toBeCloseTo(0.6 + 0.2 * (21 / 50));
  });

  it("has forest below 500 km and mountains from there", () => {
    expect(layout(127).scenery.every((s) => s.kind === "tree")).toBe(true);
    expect(layout(2000).scenery.every((s) => s.kind === "mountain")).toBe(true);

    const mixed = layout(400).scenery.map((s) => s.kind);
    expect(mixed).toContain("tree");
    expect(mixed).toContain("mountain");
  });

  it("shows fewer milestones in a smaller window", () => {
    const mini = ownTrailLayout(127, MILESTONES, [], { behind: 2, ahead: 1 });

    expect(mini.stops.map((s) => s.milestone.km)).toEqual([75, 100, 150]);
  });
});
