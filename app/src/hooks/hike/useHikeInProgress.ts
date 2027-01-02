// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { LatLng, WalkedTrail } from "@/data/types";
import { isStoppedAtTrailEnd, recordedWalk } from "@/utils/geo/recorded-walk";
import { onHikeStateChange, readHikeState } from "@/services/location-task";
import { logger } from "@/services/logger";
import { usePathname } from "expo-router";
import { useEffect, useState } from "react";
import { AppState } from "react-native";

// keep-comment: ended: a trail walk that stopped by itself at the trail's end, and has not gone on
export type HikeStatus = "recording" | "paused" | "ended";

// keep-comment: walk is the recorded lines of a trail being walked, to show how much of it is covered; empty otherwise
export type HikeInProgress = {
  status: HikeStatus;
  distance: number;
  trail?: WalkedTrail;
  userId?: string;
  walk: LatLng[][];
} | null;

export const HIKE_IN_PROGRESS_POLL_MS = 5000;

async function readInProgress(): Promise<HikeInProgress> {
  const { isTracking, currentSegment, hike } = await readHikeState();
  const walk = hike.trail ? recordedWalk(hike, currentSegment) : [];
  const inProgress = { distance: hike.totalDistance, trail: hike.trail, userId: hike.userId, walk };
  if (isTracking) return { status: "recording", ...inProgress };
  if (isStoppedAtTrailEnd(hike)) return { status: "ended", ...inProgress };
  if (currentSegment || hike.segments.length > 0) return { status: "paused", ...inProgress };
  return null;
}

// Re-read on every navigation, since a recording starts and stops on the recorder screen. keep-comment: why the pathname is a dependency
// keep-comment: undefined until the stored recording has been read, so "none" is never guessed before it is known
export function useHikeInProgress(enabled: boolean): HikeInProgress | undefined {
  const pathname = usePathname();
  const [inProgress, setInProgress] = useState<HikeInProgress | undefined>(undefined);

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    let latest = 0;
    const refresh = () => {
      const request = ++latest;
      readInProgress()
        .then((next) => {
          if (active && request === latest) setInProgress(next);
        })
        .catch((error: unknown) => logger.warn("Reading the hike in progress failed", { errorMessage: String(error) }));
    };

    refresh();
    const interval = setInterval(refresh, HIKE_IN_PROGRESS_POLL_MS);
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "active") refresh();
    });
    const unsubscribe = onHikeStateChange(refresh);

    return () => {
      active = false;
      clearInterval(interval);
      subscription.remove();
      unsubscribe();
    };
  }, [enabled, pathname]);

  return enabled ? inProgress : null;
}
