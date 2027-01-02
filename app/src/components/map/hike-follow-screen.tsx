// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import WalkOrFollowView from "@/components/map/walk-or-follow-view";
import { TrailStack } from "@/data/types";
import { useHikeRoute } from "@/hooks/hike/useHikeRoute";
import CoordinateParser from "@/utils/geo/coordinate-parser";
import { useLocalSearchParams } from "expo-router";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

interface Props {
  stack: TrailStack;
}

// keep-comment: the map of an own or a shared hike; fetched by id so a deep link works, the details screen primes this cache first
export default function HikeFollowScreen({ stack }: Props) {
  const { t } = useTranslation();
  // keep-comment: shared is set for a hike someone has shared with the user, which can be walked
  const { identifier, name, shared, start } = useLocalSearchParams<{
    identifier: string;
    name?: string;
    shared?: string;
    start?: string;
  }>();
  const hikeIdentifier: string = Array.isArray(identifier) ? identifier[0] : identifier;
  const hikeName: string | undefined = Array.isArray(name) ? name[0] : name;

  const { data: coordinateJson, isLoading, isError } = useHikeRoute(hikeIdentifier);

  const path = useMemo(
    () => (coordinateJson ? CoordinateParser({ data: coordinateJson, identifier: hikeIdentifier }) : []),
    [coordinateJson, hikeIdentifier],
  );

  // Only when there is nothing to draw: a failed refetch keeps the route already shown. keep-comment: refetch-error semantics
  const failed = !isLoading && path.length === 0 && (isError || coordinateJson !== undefined);

  return (
    <WalkOrFollowView
      idPrefix="hike-follow"
      route={{ identifier: hikeIdentifier, isSharedHike: shared !== undefined }}
      stack={stack}
      name={hikeName}
      canWalk={shared !== undefined}
      start={start !== undefined}
      path={path}
      isLoading={isLoading}
      errorMessage={failed ? t("map.loadError") : undefined}
    />
  );
}
