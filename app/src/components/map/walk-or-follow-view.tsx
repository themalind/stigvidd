// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { useAuth } from "@/components/auth/auth-provider";
import RouteFollowView, { FollowObstacles } from "@/components/map/route-follow-view";
import TrailWalkFollow from "@/components/trail/walk/trail-walk-follow";
import { TrailStack, WalkedRoute } from "@/data/types";
import { useAchievementsEnabled } from "@/hooks/achievements/useAchievementsEnabled";
import { useHikeInProgress } from "@/hooks/hike/useHikeInProgress";
import { router, useIsFocused } from "expo-router";

interface Props {
  idPrefix: string;
  route: WalkedRoute;
  stack: TrailStack;
  name: string | undefined;
  isNameLoading?: boolean;
  // keep-comment: false for a route that is only to be looked at, such as one's own hike
  canWalk: boolean;
  // keep-comment: opened by the button that starts the walk; the map alone opens without it
  start: boolean;
  path: GeoJSON.Position[];
  isLoading: boolean;
  errorMessage?: string;
  obstacles?: FollowObstacles;
}

// keep-comment: a route's map; it is the walk's screen when this stack's walk of this route is on, or when one can be started
export default function WalkOrFollowView({
  idPrefix,
  route,
  stack,
  name,
  isNameLoading = false,
  canWalk,
  start,
  path,
  isLoading,
  errorMessage,
  obstacles,
}: Props) {
  const { isAuthenticated } = useAuth();
  const isFocused = useIsFocused();
  const inProgress = useHikeInProgress(isAuthenticated);
  const mayWalk = useAchievementsEnabled() && canWalk;

  // keep-comment: the two modes are different maps, so what decides between them is read before either is built
  if (inProgress === undefined || (mayWalk && inProgress === null && isNameLoading)) return null;

  const walked = inProgress?.trail;
  const walkingHere = walked?.identifier === route.identifier && walked.stack === stack ? walked : undefined;
  // keep-comment: walking a route belongs to achievements, and one recording runs at a time
  const readyToWalk = mayWalk && inProgress === null && name !== undefined ? { ...route, name, stack } : undefined;
  const walkedTrail = walkingHere ?? readyToWalk;

  if (walkedTrail) {
    return (
      <TrailWalkFollow
        trail={walkedTrail}
        path={path}
        isLoading={isLoading}
        errorMessage={errorMessage}
        obstacles={obstacles}
        // keep-comment: only in view: a walk never starts unseen, and setParams changes the focused route
        onAutoStart={start && isFocused ? () => router.setParams({ start: undefined }) : undefined}
      />
    );
  }

  return (
    <RouteFollowView
      idPrefix={idPrefix}
      path={path}
      title={name}
      isLoading={isLoading}
      errorMessage={errorMessage}
      obstacles={obstacles}
    />
  );
}
