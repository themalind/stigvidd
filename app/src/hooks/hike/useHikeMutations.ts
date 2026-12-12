// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { deleteHike, updateHike } from "@/api/hikes";
import { showErrorAtom, showSuccessAtom } from "@/atoms/snackbar-atoms";
import { stigviddUserAtom } from "@/atoms/user-atoms";
import { Hike, UpdateHikeRequest } from "@/data/types";
import { myHikesQueryKey } from "@/hooks/hike/useMyHikes";
import { outgoingSharesQueryKey } from "@/hooks/shared-hikes/useOutgoingShares";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAtomValue, useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";

export function useHikeMutations() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const user = useAtomValue(stigviddUserAtom);
  const setErrorMsg = useSetAtom(showErrorAtom);
  const setSuccessMsg = useSetAtom(showSuccessAtom);
  const listKey = myHikesQueryKey(user.data?.identifier);

  const updateMutation = useMutation({
    mutationFn: (request: UpdateHikeRequest) => updateHike(request),
    onSuccess: (updated) => {
      queryClient.setQueryData<Hike[]>(listKey, (hikes) =>
        hikes?.map((h) => (h.identifier === updated.identifier ? { ...h, ...updated } : h)),
      );
      void queryClient.invalidateQueries({ queryKey: listKey });
    },
    onError: () => setErrorMsg(t("hike.updateError")),
  });

  const deleteMutation = useMutation({
    mutationFn: (hikeIdentifier: string) => deleteHike(hikeIdentifier),
    onSuccess: () => {
      setSuccessMsg(t("hike.deleted"));
      void queryClient.invalidateQueries({ queryKey: listKey });
      void queryClient.invalidateQueries({ queryKey: outgoingSharesQueryKey });
    },
    onError: () => setErrorMsg(t("hike.genericError")),
  });

  return { updateMutation, deleteMutation };
}
