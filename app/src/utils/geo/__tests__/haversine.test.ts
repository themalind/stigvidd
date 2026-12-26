// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { haversineDistance, isNearTrail, nearnessToTrail } from "../haversine";

describe("haversineDistance", () => {
  it("returns 0 when both points are identical", () => {
    expect(haversineDistance(57.7, 12.0, 57.7, 12.0)).toBe(0);
  });

  it("returns a positive distance between two different points", () => {
    const distance = haversineDistance(57.7, 12.0, 57.8, 12.1);
    expect(distance).toBeGreaterThan(0);
  });

  it("calculates a roughly correct distance (Gothenburg to Borås ~60km)", () => {
    // Gothenburg: 57.7089, 11.9746 — Borås: 57.7210, 12.9401
    const distance = haversineDistance(57.7089, 11.9746, 57.721, 12.9401);
    expect(distance).toBeGreaterThan(55000);
    expect(distance).toBeLessThan(65000);
  });

  it("is symmetric — same distance regardless of direction", () => {
    const d1 = haversineDistance(57.7, 12.0, 57.8, 12.1);
    const d2 = haversineDistance(57.8, 12.1, 57.7, 12.0);
    expect(d1).toBeCloseTo(d2, 5);
  });
});

describe("isNearTrail", () => {
  // GeoJSON positions: [longitude, latitude]
  const trailCoords: [number, number][] = [
    [12.0, 57.7],
    [12.01, 57.71],
    [12.02, 57.72],
  ];

  it("returns true when user stands on the trail", () => {
    expect(isNearTrail(57.7, 12.0, trailCoords)).toBe(true);
  });

  it("returns true when user is within default 500m threshold", () => {
    // About 60 m from the start
    expect(isNearTrail(57.7005, 12.0005, trailCoords)).toBe(true);
  });

  it("returns false when user is far from the trail", () => {
    // Stockholm, far from the trail coords above
    expect(isNearTrail(59.3293, 18.0686, trailCoords)).toBe(false);
  });

  it("returns false when trail has no coordinates", () => {
    expect(isNearTrail(57.7, 12.0, [])).toBe(false);
  });

  it("measures to the line beside a straight stretch, not to the points at its ends", () => {
    const straight = [
      [12.0, 57.7],
      [12.1, 57.7],
    ];

    expect(isNearTrail(57.701, 12.05, straight)).toBe(true);
    expect(isNearTrail(57.71, 12.05, straight)).toBe(false);
  });

  it("respects a custom threshold", () => {
    // 100 m south of the start — outside 50 m, inside 500 m
    expect(isNearTrail(57.6991, 12.0, trailCoords, 50)).toBe(false);
    expect(isNearTrail(57.6991, 12.0, trailCoords, 500)).toBe(true);
  });
});

describe("nearnessToTrail", () => {
  const trail = [
    [12.0, 57.7],
    [12.01, 57.71],
  ];

  it.each([
    {
      nearness: "near",
      fix: { latitude: 57.7, longitude: 12.0, accuracy: 3000 },
      when: "on the trail, however coarse",
    },
    { nearness: "far", fix: { latitude: 57.75, longitude: 12.0, accuracy: 12 }, when: "away with a good fix" },
    { nearness: "far", fix: { latitude: 57.75, longitude: 12.0, accuracy: null }, when: "away with no accuracy given" },
    {
      nearness: "uncertain",
      fix: { latitude: 57.75, longitude: 12.0, accuracy: 3000 },
      when: "away with a coarse fix",
    },
  ])("is $nearness $when", ({ nearness, fix }) => {
    expect(nearnessToTrail(fix, trail)).toBe(nearness);
  });
});
