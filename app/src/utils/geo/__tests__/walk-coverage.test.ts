// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { LatLng } from "@/data/types";
import { defined } from "@/test/defined";
import { north } from "@/test/fixtures/trail";
import { TrailCoverageResult, TrailPieces } from "../trail-pieces";
import { WalkCoverage } from "../walk-coverage";
import fixture from "./fixtures/trail-coverage-shared.json";

type Walk = keyof typeof fixture.walks;

function latLngs(positions: number[][]): LatLng[] {
  return positions.map(([longitude, latitude]) => ({
    longitude: defined(longitude, "lng"),
    latitude: defined(latitude, "lat"),
  }));
}

const trail = new TrailPieces(latLngs(fixture.trail));

function walk(name: Walk): LatLng[] {
  return latLngs(fixture.walks[name]);
}

// keep-comment: the server's stored stretches and a whole walk at once
function measureTrailCoverage(pieces: TrailPieces, stored: LatLng[][], walked: LatLng[][]): TrailCoverageResult {
  const { covered } = new WalkCoverage(pieces).measure(walked);
  return pieces.result(new Set([...pieces.storedCovered(stored), ...covered]));
}

// keep-comment: each walk is measured on top of what the walks before it covered, as the server stores one hike at a time
function percentOf(line: "trail" | "outAndBackTrail", ...walks: Walk[]): number {
  const pieces = new TrailPieces(latLngs(fixture[line]));
  let result = measureTrailCoverage(pieces, [], []);
  for (const name of walks) result = measureTrailCoverage(pieces, result.covered, [walk(name)]);
  return result.percent;
}

describe("a walk's coverage of a trail", () => {
  // keep-comment: the backend's numbers for the same file (TrailCoverageSharedFixtureTests); both must count a walk alike
  it.each<[string, "trail" | "outAndBackTrail", Walk[], number]>([
    ["a whole lap", "trail", ["wholeLap"], 100],
    ["half a lap", "trail", ["halfLap"], 49.97],
    ["a parallel path 40 m outside", "trail", ["parallelOutside40"], 0],
    ["an out-and-back trail walked one way", "outAndBackTrail", ["outAndBackOneWay"], 99.91],
  ])("counts %s as the backend does", (_, line, walks, expected) => {
    expect(percentOf(line, ...walks)).toBe(expected);
  });

  // keep-comment: the server stores the first walk simplified to 2 m before adding the second; this test keeps it unsimplified
  it("counts two halves within 0.1 of the backend", () => {
    expect(Math.abs(percentOf("trail", "halfLap", "secondHalf") - 99.95)).toBeLessThanOrEqual(0.1);
  });

  it("does not cover the trail ahead of where a walk stopped", () => {
    const stoppedEarly = measureTrailCoverage(trail, [], [walk("halfLap").slice(0, 100)]);
    const walkedOn = measureTrailCoverage(trail, [], [walk("halfLap").slice(0, 101)]);

    expect(walkedOn.percent - stoppedEarly.percent).toBeLessThan(0.3);
  });

  it("does not count a GPS jump as walked", () => {
    const before = walk("wholeLap").slice(0, 100);
    const after = walk("wholeLap").slice(130, 200);
    const jumped = measureTrailCoverage(trail, [], [[...before, ...after]]).percent;

    expect(jumped).toBe(measureTrailCoverage(trail, [], [before, after]).percent);
    expect(jumped).toBeLessThan(measureTrailCoverage(trail, [], [walk("wholeLap").slice(0, 200)]).percent);
  });

  it("returns the covered stretches as lines along the trail", () => {
    const { covered } = measureTrailCoverage(trail, [], [walk("halfLap")]);

    expect(covered.length).toBeGreaterThan(0);
    expect(covered.every((line) => line.length >= 2)).toBe(true);
  });

  it("measures stored stretches like the walk that made them", () => {
    const first = measureTrailCoverage(trail, [], [walk("halfLap")]);

    expect(measureTrailCoverage(trail, first.covered, []).percent).toBe(first.percent);
  });

  // keep-comment: a hairpin with its legs 20 m apart, nearer than the 25 m a GPS track is allowed to be off
  it("does not spread a stored stretch to the leg beside it", () => {
    const west = { latitude: 57.7, longitude: 12.9 };
    const east = { latitude: 57.7, longitude: 12.91 };
    const north = 20 / 111_370;
    const hairpin = new TrailPieces([
      west,
      east,
      { ...east, latitude: east.latitude + north },
      { ...west, latitude: west.latitude + north },
    ]);

    expect(measureTrailCoverage(hairpin, [[west, east]], []).percent).toBeCloseTo(49, 0);
  });

  it("covers nothing of an empty trail", () => {
    expect(measureTrailCoverage(new TrailPieces([]), [], [walk("wholeLap")]).percent).toBe(0);
  });
});

describe("WalkCoverage", () => {
  it("fed point by point covers what the whole walk covers", () => {
    const whole = new WalkCoverage(trail);
    whole.update([walk("halfLap")]);
    const live = new WalkCoverage(trail);
    walk("halfLap").forEach((_, index) => live.update([walk("halfLap").slice(0, index + 1)]));

    expect([...live.covered()].sort()).toEqual([...whole.covered()].sort());
  });

  it("starts over when a short segment is dropped and another takes its place", () => {
    const live = new WalkCoverage(trail);
    live.update([walk("halfLap").slice(0, 50), walk("wholeLap").slice(300, 310)]);
    live.update([walk("halfLap").slice(0, 50), walk("wholeLap").slice(500, 520)]);
    const fresh = new WalkCoverage(trail);
    fresh.update([walk("halfLap").slice(0, 50), walk("wholeLap").slice(500, 520)]);

    expect([...live.covered()].sort()).toEqual([...fresh.covered()].sort());
  });

  it("finds a walk on a path 40 m beside the trail, with the nearest point on the trail", () => {
    const live = new WalkCoverage(trail);
    live.update([walk("parallelOutside40")]);
    const beside = defined(live.offTrail(), "off trail");

    expect(beside.metres).toBeGreaterThanOrEqual(35);
    expect(beside.metres).toBeLessThanOrEqual(45);
    expect(beside.position.latitude).toBeCloseTo(defined(walk("parallelOutside40").at(-1), "last").latitude, 9);
  });

  it("does not take GPS scatter on the trail for a path beside it", () => {
    const live = new WalkCoverage(trail);
    live.update([walk("wholeLap")]);

    expect(live.offTrail()).toBeNull();
  });

  it("does not call a walk far from the trail a path beside it", () => {
    const live = new WalkCoverage(trail);
    live.update([
      walk("parallelOutside40").map(({ latitude, longitude }) => ({ latitude: latitude + 0.05, longitude })),
    ]);

    expect(live.offTrail()).toBeNull();
  });

  describe("arriving where a lap can end", () => {
    const line = north(0, 0.01);
    const pathNorth = new TrailPieces(line);

    function arrived(pieces: TrailPieces, ...walked: LatLng[][]): boolean {
      const live = new WalkCoverage(pieces);
      live.update(walked);
      return live.stops(15).length > 0;
    }

    it("comes back to where it came onto a loop, midway along it", () => {
      const lap = walk("wholeLap");
      const fromMidway = [...lap.slice(435), ...lap.slice(0, 435)];

      expect(arrived(trail, fromMidway)).toBe(true);
      expect(arrived(trail, fromMidway.slice(0, 200))).toBe(false);
    });

    it("counts from where the walk met the trail, not from where the recording began", () => {
      const lap = walk("wholeLap");
      const start = defined(lap[435], "midway");
      const farAway = { latitude: start.latitude + 0.02, longitude: start.longitude };

      expect(arrived(trail, [farAway], lap.slice(435, 650), [farAway])).toBe(false);
      expect(arrived(trail, [farAway], [...lap.slice(435), ...lap.slice(0, 435)])).toBe(true);
    });

    it("is at the far end of a trail from A to B, at 11 m from it but not at 22 m", () => {
      expect(arrived(pathNorth, line.slice(0, -1))).toBe(true);
      expect(arrived(pathNorth, line.slice(0, -2))).toBe(false);
    });

    it("has not arrived a few steps from where it began, midway or at the trail's end", () => {
      expect(arrived(pathNorth, line.slice(50, 54))).toBe(false);
      expect(arrived(pathNorth, line.slice(0, 4))).toBe(false);
    });

    it("is nowhere before the first point", () => {
      expect(arrived(pathNorth, [])).toBe(false);
    });
  });

  it("waits for 30 m of walking before saying so", () => {
    const live = new WalkCoverage(trail);
    live.update([walk("parallelOutside40").slice(0, 3)]);

    expect(live.offTrail()).toBeNull();
  });
});
