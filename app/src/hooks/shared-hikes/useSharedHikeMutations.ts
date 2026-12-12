// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { isApiStatus } from "@/api/core/api-error";
import { acceptSharedHike, rejectSharedHike, removeSharedHike } from "@/api/shared-hikes";
import { showErrorAtom, showSuccessAtom, showWarningAtom } from "@/atoms/snackbar-atoms";
import { stigviddUserAtom } from "@/atoms/user-atoms";
import { queryKeys } from "@/constants/query-keys";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAtomValue, useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";

export function useSharedHikeMutations() {
  const queryClient = useQueryClient();
  const setSuccessMsg = useSetAtom(showSuccessAtom);
  const setErrorMsg = useSetAtom(showErrorAtom);
  const setWarningMsg = useSetAtom(showWarningAtom);
  const { t } = useTranslation();
  const user = useAtomValue(stigviddUserAtom);

  const acceptMutation = useMutation({
    mutationFn: (hikeIdentifier: string) => acceptSharedHike(hikeIdentifier),
    onSuccess: () => {
      // keep-comment: also covers the incoming list, keyed under the same prefix
      void queryClient.invalidateQueries({ queryKey: queryKeys.sharedHikes.all });
      setSuccessMsg(t("hike.hikeAdded"));
    },
    onError: (error) => {
      if (isApiStatus(error, 404)) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.sharedHikes.all });
        setWarningMsg(t("hike.shareGone"));
        return;
      }
      setErrorMsg(t("friends.acceptError"));
    },
  });

  const rejectMutation = useMutation({
    mutationFn: (hikeIdentifier: string) => rejectSharedHike(hikeIdentifier),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.sharedHikes.allIncoming });
      setSuccessMsg(t("hike.incomingRejected"));
    },
    onError: (error) => {
      if (isApiStatus(error, 404)) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.sharedHikes.all });
        setSuccessMsg(t("hike.incomingRejected"));
        return;
      }
      setErrorMsg(t("friends.rejectError"));
    },
  });

  const removeMutation = useMutation({
    mutationFn: (hikeIdentifier: string) => removeSharedHike(hikeIdentifier),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.sharedHikes.list(user.data?.identifier) });
      setSuccessMsg(t("hike.sharedHikeDeleted"));
    },
    onError: () => setErrorMsg(t("hike.genericError")),
  });

  return { acceptMutation, rejectMutation, removeMutation };
}
