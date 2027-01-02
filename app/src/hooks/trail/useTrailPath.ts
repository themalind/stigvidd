// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { LatLng, WalkedRoute } from "@/data/types";
import { useHikeRoute } from "@/hooks/hike/useHikeRoute";
import CoordinateParser from "@/utils/geo/coordinate-parser";
import { lngLat } from "@/utils/geo/geojson";
import { useMemo } from "react";
import { useTrailCoordinates } from "./useTrailCoordinates";

// keep-comment: the trail's line as recorded points are written, to measure a walk against; null until it has loaded
export function useTrailPath(route: WalkedRoute | undefined): LatLng[] | null {
  const identifier = route?.identifier ?? "";
  const isSharedHike = route?.isSharedHike ?? false;
  const { data: trail } = useTrailCoordinates(identifier, { enabled: !isSharedHike });
  const { data: hike } = useHikeRoute(identifier, { enabled: isSharedHike });
  const data = isSharedHike ? hike : trail?.coordinates;

  return useMemo(() => {
    if (!data) return null;
    return CoordinateParser({ data, identifier }).map((position) => {
      const [longitude, latitude] = lngLat(position);
      return { latitude, longitude };
    });
  }, [data, identifier]);
}
