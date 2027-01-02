// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import WalkOrFollowView from "@/components/map/walk-or-follow-view";
import { TrailStack } from "@/data/types";
import { useTrailCoordinates } from "@/hooks/trail/useTrailCoordinates";
import { useTrailCard } from "@/hooks/trail/useTrailCard";
import { useTrailObstacles } from "@/hooks/trail/useTrailObstacles";
import CoordinateParser from "@/utils/geo/coordinate-parser";
import { useLocalSearchParams } from "expo-router";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

interface Props {
  stack: TrailStack;
}

export default function TrailFollowScreen({ stack }: Props) {
  const { t } = useTranslation();
  const { identifier, start } = useLocalSearchParams<{ identifier: string; start?: string }>();
  const normalizedIdentifier: string = Array.isArray(identifier) ? identifier[0] : identifier;

  const { card, isLoading: cardLoading } = useTrailCard(normalizedIdentifier);

  const { data: coords, isLoading, isError } = useTrailCoordinates(normalizedIdentifier);
  const { data: obstacleItems } = useTrailObstacles(normalizedIdentifier);

  const obstacles = useMemo(
    () => (normalizedIdentifier ? { trailIdentifier: normalizedIdentifier, items: obstacleItems ?? [] } : undefined),
    [normalizedIdentifier, obstacleItems],
  );

  const path = useMemo(
    () => (coords ? CoordinateParser({ data: coords.coordinates, identifier: normalizedIdentifier }) : []),
    [coords, normalizedIdentifier],
  );

  // Only when there is nothing to draw: a failed refetch keeps the route already shown. keep-comment: refetch-error semantics
  const failed = !isLoading && path.length === 0 && (isError || coords !== undefined);
  const errorMessage = failed ? t("map.loadError") : undefined;

  return (
    <WalkOrFollowView
      idPrefix="follow"
      route={{ identifier: normalizedIdentifier }}
      stack={stack}
      name={card?.name}
      isNameLoading={cardLoading}
      canWalk
      start={start !== undefined}
      path={path}
      isLoading={isLoading}
      errorMessage={errorMessage}
      obstacles={obstacles}
    />
  );
}
