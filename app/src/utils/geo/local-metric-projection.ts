// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { LatLng } from "@/data/types";

export type Metric = { x: number; y: number };

// keep-comment: degrees onto a flat plane in metres centred on the data, the same series as the backend's LocalMetricProjection
export class LocalMetricProjection {
  private readonly metresPerDegreeLatitude: number;
  private readonly metresPerDegreeLongitude: number;

  private constructor(
    private readonly originLongitude: number,
    private readonly originLatitude: number,
  ) {
    const radians = (originLatitude * Math.PI) / 180;
    this.metresPerDegreeLatitude = 111132.92 - 559.82 * Math.cos(2 * radians) + 1.175 * Math.cos(4 * radians);
    this.metresPerDegreeLongitude = 111412.84 * Math.cos(radians) - 93.5 * Math.cos(3 * radians);
  }

  // keep-comment: the middle of the points' bounding box
  static centredOn(points: readonly LatLng[]): LocalMetricProjection {
    if (points.length === 0) return new LocalMetricProjection(0, 0);
    const longitudes = points.map((point) => point.longitude);
    const latitudes = points.map((point) => point.latitude);
    return new LocalMetricProjection(
      (Math.min(...longitudes) + Math.max(...longitudes)) / 2,
      (Math.min(...latitudes) + Math.max(...latitudes)) / 2,
    );
  }

  project(point: LatLng): Metric {
    return {
      x: (point.longitude - this.originLongitude) * this.metresPerDegreeLongitude,
      y: (point.latitude - this.originLatitude) * this.metresPerDegreeLatitude,
    };
  }

  unproject(point: Metric): LatLng {
    return {
      longitude: point.x / this.metresPerDegreeLongitude + this.originLongitude,
      latitude: point.y / this.metresPerDegreeLatitude + this.originLatitude,
    };
  }
}
