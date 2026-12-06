// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { Segment } from "@/data/types";
import { flattenSegments, recomputeTrimmedHike } from "@/components/hike/trim-hike";

function segment(points: [number, number, number][]): Segment {
  const coordinates = points.map(([latitude, longitude, timeStamp]) => ({
    data: { latitude, longitude },
    timeStamp,
  }));
  return { coordinates, distance: 0, startTime: points[0]?.[2] ?? 0 };
}

// keep-comment: ~111 m north per 0.001 latitude, so every distance is comfortably non-zero
const oneSegment: Segment[] = [
  segment([
    [57.0, 12.0, 1000],
    [57.001, 12.0, 4000],
    [57.002, 12.0, 7000],
    [57.003, 12.0, 10000],
  ]),
];

describe("recomputeTrimmedHike", () => {
  it("returns zeros for an empty hike", () => {
    expect(recomputeTrimmedHike([], 0, 10)).toEqual({ coordinates: [], distance: 0, duration: 0 });
  });

  it("keeps the whole route when the range spans every point", () => {
    const result = recomputeTrimmedHike(oneSegment, 0, 3);
    expect(result.coordinates).toHaveLength(4);
    expect(result.duration).toBe(9000);
    expect(result.distance).toBeGreaterThan(0);
  });

  it("drops trailing points and their distance/time when the end is trimmed", () => {
    const full = recomputeTrimmedHike(oneSegment, 0, 3);
    const trimmed = recomputeTrimmedHike(oneSegment, 0, 1);

    expect(trimmed.coordinates).toHaveLength(2);
    expect(trimmed.duration).toBe(3000); // 4000 - 1000
    expect(trimmed.distance).toBeLessThan(full.distance);
  });

  it("drops leading points when the start is trimmed", () => {
    const trimmed = recomputeTrimmedHike(oneSegment, 2, 3);
    expect(trimmed.coordinates).toHaveLength(2);
    expect(trimmed.duration).toBe(3000); // 10000 - 7000
  });

  it("clamps and orders out-of-range indices", () => {
    const result = recomputeTrimmedHike(oneSegment, -5, 99);
    expect(result.coordinates).toHaveLength(4);
    expect(result.duration).toBe(9000);
  });

  it("rounds duration to a whole number so iOS fractional-ms timestamps stay int-safe", () => {
    // keep-comment: iOS timestamps carry fractional ms, and the backend's int Duration answers 400
    const iosSegment: Segment[] = [
      segment([
        [57.0, 12.0, 1000.1],
        [57.001, 12.0, 4000.2],
      ]),
    ];
    const result = recomputeTrimmedHike(iosSegment, 0, 1);
    expect(Number.isInteger(result.duration)).toBe(true);
    expect(result.duration).toBe(3000); // Math.round(4000.2 - 1000.1)
  });

  it("does not count the pause gap between segments as distance or time", () => {
    const segments: Segment[] = [
      segment([
        [57.0, 12.0, 1000],
        [57.001, 12.0, 3000],
      ]),
      segment([
        [58.0, 13.0, 600000], // far away, ~10 min later
        [58.001, 13.0, 602000],
      ]),
    ];

    const result = recomputeTrimmedHike(segments, 0, 3);

    expect(result.duration).toBe(2000 + 2000);

    const within =
      recomputeTrimmedHike(segments.slice(0, 1), 0, 1).distance +
      recomputeTrimmedHike(segments.slice(1, 2), 0, 1).distance;
    expect(result.distance).toBe(within);
  });
});

describe("recomputeTrimmedHike, the points it saves", () => {
  const withPause: Segment[] = [
    segment([
      [57.0, 12.0, 1000],
      [57.001, 12.0, 4000],
    ]),
    segment([
      [57.01, 12.0, 600000],
      [57.011, 12.0, 603000],
    ]),
  ];

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("gives every point its time and its segment, two segments across a pause", () => {
    const result = recomputeTrimmedHike(withPause, 0, 3);

    expect(result.coordinates).toEqual([
      { latitude: 57.0, longitude: 12.0, time: 1000, segment: 0 },
      { latitude: 57.001, longitude: 12.0, time: 4000, segment: 0 },
      { latitude: 57.01, longitude: 12.0, time: 600000, segment: 1 },
      { latitude: 57.011, longitude: 12.0, time: 603000, segment: 1 },
    ]);
  });

  it("keeps the times and segments of the points left after a trim", () => {
    const result = recomputeTrimmedHike(withPause, 1, 2);

    expect(result.coordinates.map((p) => [p.time, p.segment])).toEqual([
      [4000, 0],
      [600000, 1],
    ]);
  });

  it("rounds fractional-ms point times, as iOS gives them", () => {
    const ios: Segment[] = [
      segment([
        [57.0, 12.0, 1000.4],
        [57.001, 12.0, 4000.6],
      ]),
    ];

    const result = recomputeTrimmedHike(ios, 0, 1);

    expect(result.coordinates.map((p) => p.time)).toEqual([1000, 4001]);
  });

  it("gives the phone's UTC offset at the first kept point, east of UTC as positive", () => {
    const offset = jest.spyOn(Date.prototype, "getTimezoneOffset").mockReturnValue(-120);

    const result = recomputeTrimmedHike(withPause, 1, 3);

    expect(result.utcOffsetMinutes).toBe(120);
    expect(offset.mock.contexts[0]).toEqual(new Date(4000));
  });
});

describe("flattenSegments", () => {
  it("tags each point with its source segment in order", () => {
    const segments: Segment[] = [
      segment([
        [57.0, 12.0, 1000],
        [57.001, 12.0, 2000],
      ]),
      segment([[58.0, 13.0, 3000]]),
    ];

    const flat = flattenSegments(segments);
    expect(flat.map((p) => p.segment)).toEqual([0, 0, 1]);
    expect(flat).toHaveLength(3);
  });
});
