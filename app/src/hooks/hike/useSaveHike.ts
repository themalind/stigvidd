// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { createHike } from "@/api/hikes";
import { isUnauthorized, withUnauthorizedRetry } from "@/api/core/unauthorized";
import { showErrorAtom } from "@/atoms/snackbar-atoms";
import { queryKeys } from "@/constants/query-keys";
import { ActiveHike, CreateHikeRequest } from "@/data/types";
import { refetchUnseenBadgesAfterSave } from "@/hooks/achievements/unseen-badges";
import { refetchAchievementsAfterSave, refetchAchievementsAfterTrailWalk } from "@/hooks/achievements/useAchievements";
import { refetchTrailProgressAfterSave } from "@/hooks/achievements/useTrailProgress";
import { useIsMutating, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";

const SAVE_HIKE = ["saveHike"];

type Save = { newHike: CreateHikeRequest; recording: ActiveHike };

// keep-comment: counted in the whole app, since the screen can be left and opened again while it saves
export function useIsSavingHike(): boolean {
  return useIsMutating({ mutationKey: SAVE_HIKE }) > 0;
}

// keep-comment: saves a recorded walk and has the badges, and the walked trail's progress, fetched again; a failed save keeps the recording
// keep-comment: onSaved gets the recording as it was sent, since the stored one can have changed meanwhile; its promise is waited for, so isSaving lasts until the recording is cleared
export function useSaveHike(onSaved: (recording: ActiveHike) => void | Promise<void>) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const setErrorMsg = useSetAtom(showErrorAtom);

  const { mutate } = useMutation({
    mutationKey: SAVE_HIKE,
    mutationFn: ({ newHike }: Save) => withUnauthorizedRetry(() => createHike(newHike)),
    onSuccess: async (_saved, { newHike: { trailIdentifier, sharedHikeIdentifier }, recording }) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.hikes.all });
      const cleared = onSaved(recording);
      // keep-comment: void is safe, the refetches log their own failure
      void refetchUnseenBadgesAfterSave(queryClient);
      const walkedIdentifier = trailIdentifier ?? sharedHikeIdentifier;
      if (walkedIdentifier) {
        const route = { identifier: walkedIdentifier, isSharedHike: sharedHikeIdentifier !== undefined };
        const trailFetched = refetchTrailProgressAfterSave(queryClient, route);
        void refetchAchievementsAfterTrailWalk(queryClient, trailFetched);
      } else {
        void refetchAchievementsAfterSave(queryClient);
      }
      await cleared;
    },
    onError: (error) => {
      setErrorMsg(t(isUnauthorized(error) ? "hike.errorSavingSignedOut" : "hike.errorSaving"));
    },
  });

  const isSaving = useIsSavingHike();

  // keep-comment: asks the client, since a second press can come before isSaving has locked the button
  const saveHike = (newHike: CreateHikeRequest, recording: ActiveHike) => {
    if (queryClient.isMutating({ mutationKey: SAVE_HIKE }) === 0) mutate({ newHike, recording });
  };

  return { saveHike, isSaving };
}
