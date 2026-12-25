// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import {
  acceptEventInvitation,
  declineEventInvitation,
  joinEvent,
  leaveEvent,
  markEventInterested,
  unmarkEventInterested,
} from "@/api/events";
import { showSuccessAtom } from "@/atoms/snackbar-atoms";
import { queryKeys } from "@/constants/query-keys";
import { HikingEvent } from "@/data/types";
import { track } from "@/services/analytics";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { useEventErrorHandler } from "./useEventErrorHandler";

export function useEventMutations() {
  const { t } = useTranslation();
  const setSuccessMsg = useSetAtom(showSuccessAtom);
  const { refresh, onEventError } = useEventErrorHandler();
  const queryClient = useQueryClient();

  const joinMutation = useMutation({
    mutationFn: (identifier: string) => joinEvent(identifier),
    onSuccess: () => {
      track("event.membership_changed", { action: "join" });
      refresh();
      setSuccessMsg(t("events.joined"));
    },
    onError: (error) => onEventError(error, "join"),
  });

  // Only a participant or invitee can read a private event, so leaving or declining one loses it. keep-comment: why these skip its refetch
  const refreshAfterLeaving = (identifier: string) => {
    const cached = queryClient.getQueriesData<HikingEvent>({ queryKey: queryKeys.events.detailForAnyone(identifier) });
    const isPrivate = cached.some(([, event]) => event?.visibility === "Private");
    refresh(isPrivate ? identifier : undefined);
  };

  const leaveMutation = useMutation({
    mutationFn: (identifier: string) => leaveEvent(identifier),
    onSuccess: (_data, identifier) => {
      track("event.membership_changed", { action: "leave" });
      refreshAfterLeaving(identifier);
      setSuccessMsg(t("events.left"));
    },
    onError: (error) => onEventError(error),
  });

  const interestedMutation = useMutation({
    mutationFn: ({ identifier, interested }: { identifier: string; interested: boolean }) =>
      interested ? markEventInterested(identifier) : unmarkEventInterested(identifier),
    onSuccess: () => refresh(),
    onError: (error) => onEventError(error),
  });

  const acceptInvitationMutation = useMutation({
    mutationFn: (identifier: string) => acceptEventInvitation(identifier),
    onSuccess: () => {
      track("event.membership_changed", { action: "accept" });
      refresh();
      setSuccessMsg(t("events.accepted"));
    },
    onError: (error) => onEventError(error),
  });

  const declineInvitationMutation = useMutation({
    mutationFn: (identifier: string) => declineEventInvitation(identifier),
    onSuccess: (_data, identifier) => {
      track("event.membership_changed", { action: "decline" });
      refreshAfterLeaving(identifier);
      setSuccessMsg(t("events.declined"));
    },
    onError: (error) => onEventError(error),
  });

  return {
    joinMutation,
    leaveMutation,
    interestedMutation,
    acceptInvitationMutation,
    declineInvitationMutation,
  };
}
