// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { useAuth } from "@/components/auth/auth-provider";
import RouteFollowView from "@/components/map/route-follow-view";
import TrailWalkFollow from "@/components/trail/walk/trail-walk-follow";
import { TrailStack } from "@/data/types";
import { useHikeInProgress } from "@/hooks/hike/useHikeInProgress";
import { useTrailCoordinates } from "@/hooks/trail/useTrailCoordinates";
import { useTrailCard } from "@/hooks/trail/useTrailCard";
import { useTrailObstacles } from "@/hooks/trail/useTrailObstacles";
import CoordinateParser from "@/utils/geo/coordinate-parser";
import { router, useLocalSearchParams } from "expo-router";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";

interface Props {
  stack: TrailStack;
}

// keep-comment: the trail's map; it is the "Gå leden" screen when this stack's walk of this trail is on, or when opened to start one
export default function TrailFollowScreen({ stack }: Props) {
  const { t } = useTranslation();
  const { identifier, walk } = useLocalSearchParams<{ identifier: string; walk?: string }>();
  const normalizedIdentifier: string = Array.isArray(identifier) ? identifier[0] : identifier;
  const { isAuthenticated } = useAuth();
  const inProgress = useHikeInProgress(isAuthenticated);

  const { card } = useTrailCard(normalizedIdentifier);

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

  // keep-comment: the two modes are different maps, so the stored recording is read before either is built
  if (inProgress === undefined) return null;

  const walked = inProgress?.trail;
  const walkingHere = walked?.identifier === normalizedIdentifier && walked.stack === stack ? walked : undefined;
  // keep-comment: opened from the trail page to start a walk; another recording in progress blocks it there
  const readyToWalk =
    walk === "1" && inProgress === null && card !== null
      ? { identifier: normalizedIdentifier, name: card.name, stack }
      : undefined;
  const walkedTrail = walkingHere ?? readyToWalk;

  if (walkedTrail) {
    return (
      <TrailWalkFollow
        trail={walkedTrail}
        path={path}
        isLoading={isLoading}
        errorMessage={errorMessage}
        obstacles={obstacles}
        onFinished={() => router.setParams({ walk: undefined })}
      />
    );
  }

  return (
    <RouteFollowView
      idPrefix="follow"
      path={path}
      title={card?.name}
      isLoading={isLoading}
      errorMessage={errorMessage}
      obstacles={obstacles}
    />
  );
}
