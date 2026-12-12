// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { shareHike } from "@/api/hikes";
import { reshareHike } from "@/api/shared-hikes";
import { showErrorAtom, showSuccessAtom } from "@/atoms/snackbar-atoms";
import { ReshareSharedHikeRequest, ShareHikeRequest } from "@/data/types";
import { outgoingSharesQueryKey } from "@/hooks/shared-hikes/useOutgoingShares";
import { track } from "@/services/analytics";
import { shareFailure } from "@/utils/share/share-failure";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";

interface ShareDetails {
  kind: "share" | "reshare";
  recipientCount: number;
  allowResharing: boolean;
}

const shareDetails = (request: ShareHikeRequest): ShareDetails => ({
  kind: "share",
  recipientCount: request.sharedWithNames.length,
  allowResharing: request.allowResharing,
});

const reshareDetails = (request: ReshareSharedHikeRequest): ShareDetails => ({
  kind: "reshare",
  recipientCount: request.reShareToNames.length,
  allowResharing: false,
});

// Shares one's own hike, or passes on one that was shared with the user.
export function useShareMutations() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const setErrorMsg = useSetAtom(showErrorAtom);
  const setSuccessMsg = useSetAtom(showSuccessAtom);

  const onShared = (details: ShareDetails) => {
    setSuccessMsg(t("hike.shared"));
    void queryClient.invalidateQueries({ queryKey: outgoingSharesQueryKey });
    track("hike.shared", { ...details, outcome: "success" });
  };

  const onFailed = (error: unknown, details: ShareDetails) => {
    const failure = shareFailure(error);
    if (failure === "recipient_unavailable") {
      void queryClient.invalidateQueries({ queryKey: ["friends"] });
      setErrorMsg(t("hike.recipientUnavailable"));
    } else if (failure === "not_allowed" && details.kind === "reshare") {
      setErrorMsg(t("hike.reshareNotAllowed"));
    } else {
      setErrorMsg(t("hike.genericError"));
    }
    track("hike.shared", { ...details, outcome: failure });
  };

  const shareMutation = useMutation({
    mutationFn: (request: ShareHikeRequest) => shareHike(request),
    onSuccess: (_, request) => onShared(shareDetails(request)),
    onError: (error, request) => onFailed(error, shareDetails(request)),
  });

  const reshareMutation = useMutation({
    mutationFn: (request: ReshareSharedHikeRequest) => reshareHike(request),
    onSuccess: (_, request) => onShared(reshareDetails(request)),
    onError: (error, request) => onFailed(error, reshareDetails(request)),
  });

  return { shareMutation, reshareMutation };
}
