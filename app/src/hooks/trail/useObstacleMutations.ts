// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { addSolvedVote, deleteSolvedVote, deleteTrailObstacle } from "@/api/trail-obstacles";
import { showErrorAtom } from "@/atoms/snackbar-atoms";
import { queryKeys } from "@/constants/query-keys";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";

export function useObstacleMutations(trailIdentifier: string) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const setErrorMsg = useSetAtom(showErrorAtom);

  const outcome = {
    onError: () => setErrorMsg(t("obstacle.updateError")),
    // keep-comment: also after a failure, which can mean the obstacle is already gone
    onSettled: () => void queryClient.invalidateQueries({ queryKey: queryKeys.obstacles.ofTrail(trailIdentifier) }),
  };

  const voteMutation = useMutation({ mutationFn: (identifier: string) => addSolvedVote(identifier), ...outcome });
  const undoVoteMutation = useMutation({
    mutationFn: (identifier: string) => deleteSolvedVote(identifier),
    ...outcome,
  });
  const deleteMutation = useMutation({
    mutationFn: (identifier: string) => deleteTrailObstacle(identifier),
    ...outcome,
  });

  return { voteMutation, undoVoteMutation, deleteMutation };
}
