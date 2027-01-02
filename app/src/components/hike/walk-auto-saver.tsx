// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { userAtom } from "@/atoms/auth-atoms";
import { isAutoSaveHeldAtom } from "@/atoms/hike-atoms";
import { showSuccessAtom } from "@/atoms/snackbar-atoms";
import { useSaveHike } from "@/hooks/hike/useSaveHike";
import { useIsOnline } from "@/hooks/useIsOnline";
import {
  clearSavedHike,
  isUnchangedSince,
  mutateHikeState,
  onHikeStateChange,
  readHikeState,
} from "@/services/location-task";
import { logger } from "@/services/logger";
import { isOwnWalk } from "@/utils/geo/recorded-walk";
import { useAtomValue, useSetAtom, useStore } from "jotai";
import { useEffect, useEffectEvent } from "react";
import { useTranslation } from "react-i18next";
import { AppState } from "react-native";
import { trailWalkRequest } from "./hike-request";

// keep-comment: saves a trail walk that has stopped by itself, so the user only has to start it; one that fails is tried again when the app is opened or back online
export default function WalkAutoSaver() {
  const { t } = useTranslation();
  const isOnline = useIsOnline();
  const userId = useAtomValue(userAtom)?.id;
  const showSuccess = useSetAtom(showSuccessAtom);
  const atoms = useStore();
  const isHeld = useAtomValue(isAutoSaveHeldAtom);

  const { saveHike } = useSaveHike(async (recording) => {
    try {
      const { hike } = await mutateHikeState((state) =>
        state.hike.autoSave === "waiting" && isUnchangedSince(recording, state)
          ? { ...state, hike: { ...state.hike, autoSave: "saved" } }
          : null,
      );
      // keep-comment: with the celebration still to be seen the walk is kept for it, and cleared when it is closed
      if (hike.autoSave !== "saved" || hike.trailEnd === "reached") return;
      await clearSavedHike(hike);
      if (hike.trail) showSuccess(t("walkTrail.saved", { name: hike.trail.name }));
    } catch (error) {
      logger.error("Marking the walk as saved failed", { errorMessage: String(error) });
    }
  });

  const saveIfWaiting = useEffectEvent(async () => {
    if (!isOnline || !userId) return;
    try {
      const { hike } = await readHikeState();
      // keep-comment: asked after the read, since a dialog can open during it
      if (atoms.get(isAutoSaveHeldAtom)) return;
      const own = isOwnWalk(hike, userId);
      // keep-comment: kept only for its own user's celebration; otherwise the app was closed before it was cleared
      if (hike.autoSave === "saved" && !(own && hike.trailEnd === "reached")) await clearSavedHike(hike);
      const waiting = hike.autoSave === "waiting" && own;
      const request = waiting && hike.trail ? trailWalkRequest(hike, hike.trail) : null;
      if (request) saveHike(request, hike);
    } catch (error) {
      logger.error("Saving an ended trail walk failed", { errorMessage: String(error) });
    }
  });

  useEffect(() => {
    void saveIfWaiting();
    const unsubscribe = onHikeStateChange(() => void saveIfWaiting());
    const subscription = AppState.addEventListener("change", (next) => {
      if (next === "active") void saveIfWaiting();
    });
    return () => {
      unsubscribe();
      subscription.remove();
    };
  }, [isOnline, userId, isHeld]);

  return null;
}
