// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { userAtom } from "@/atoms/auth-atoms";
import { useRouteNavigation } from "@/hooks/useRouteNavigation";
import { onHikeStateChange, readHikeState, StoredHikeState } from "@/services/location-task";
import { logger } from "@/services/logger";
import { nextFrame } from "@/services/open-route-beneath";
import { cancellation } from "@/utils/cancellation";
import { isOwnWalk } from "@/utils/geo/recorded-walk";
import { router, useNavigationContainerRef } from "expo-router";
import { useAtomValue } from "jotai";
import { useEffect } from "react";
import { AppState } from "react-native";
import { useOpenWalkedTrail } from "./useOpenWalkedTrail";

export const RECORDER_ROUTE = "/(tabs)/(profile-stack)/user/create-hike";
export const RECORDER_PATH = "/user/create-hike";

// keep-comment: shorter trips out (camera, image picker, settings) return to the screen they left, unless the walk ended meanwhile
export const AWAY_BEFORE_RECORDER_MS = 60_000;

// About two seconds. keep-comment: a navigator that never readies must not hold the check forever
const MAX_FRAMES_TO_READY = 120;

type Trip = { from: number; to: number };

function hasEnded({ hike }: StoredHikeState): boolean {
  return hike.trailEnd === "reached";
}

function isRecordingOrEnded(state: StoredHikeState): boolean {
  return state.isTracking || hasEnded(state);
}

function hasEndedDuring({ from, to }: Trip, state: StoredHikeState): boolean {
  const { trailEndedAt = 0 } = state.hike;
  return hasEnded(state) && trailEndedAt >= from && trailEndedAt <= to;
}

// keep-comment: a notification opens the app without saying so, so a start or a return leads back to a walk that is recording or has ended by itself (docs/notes/android-recording-survives-process-restart.md)
export function useOpenActiveRecording(signedIn: boolean) {
  const { currentPath } = useRouteNavigation();
  const navigation = useNavigationContainerRef();
  const openWalkedTrail = useOpenWalkedTrail();
  const userId = useAtomValue(userAtom)?.id;

  useEffect(() => {
    if (!signedIn) return;
    const { isCancelled, cancel } = cancellation();

    const openWhen = async (isWanted: (state: StoredHikeState) => boolean) => {
      try {
        const state = await readHikeState();
        if (!isWanted(state) || !isOwnWalk(state.hike, userId) || isCancelled()) return;
        const { hike } = state;
        for (let frame = 0; frame < MAX_FRAMES_TO_READY && !navigation.isReady(); frame++) await nextFrame();
        if (isCancelled() || !navigation.isReady()) return;
        // keep-comment: a trail walk is recorded in that trail's follow screen, not the recorder
        if (hike.trail) await openWalkedTrail(hike.trail);
        else if (currentPath() !== RECORDER_PATH) router.navigate(RECORDER_ROUTE, { withAnchor: true });
      } catch (error) {
        logger.error("Opening the active recording failed", { errorMessage: String(error) });
      }
    };

    void openWhen(isRecordingOrEnded);

    let backgroundedAt: number | null = null;
    let shortTrip: Trip | null = null;
    const openIfEndedDuring = (trip: Trip | null) => {
      if (trip) void openWhen((state) => hasEndedDuring(trip, state));
    };

    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "background") {
        backgroundedAt = Date.now();
        shortTrip = null;
        return;
      }
      if (next !== "active" || backgroundedAt === null) return;
      const trip = { from: backgroundedAt, to: Date.now() };
      backgroundedAt = null;
      if (trip.to - trip.from >= AWAY_BEFORE_RECORDER_MS) {
        void openWhen(isRecordingOrEnded);
        return;
      }
      shortTrip = trip;
      openIfEndedDuring(trip);
    });
    // keep-comment: iOS hands over the trip's points after the return, so the end can be stored later than this
    const unsubscribe = onHikeStateChange(() => openIfEndedDuring(shortTrip));

    return () => {
      cancel();
      subscription.remove();
      unsubscribe();
    };
  }, [signedIn, userId, currentPath, navigation, openWalkedTrail]);
}
