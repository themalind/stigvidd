// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { getFriends } from "@/api/friends";
import { userAtom } from "@/atoms/auth-atoms";
import { FRIENDS_STALE_TIME } from "@/constants/cache";
import { queryKeys } from "@/constants/query-keys";
import { useQuery } from "@tanstack/react-query";
import { useAtomValue } from "jotai";

export function useFriends(enabled: boolean) {
  const authUser = useAtomValue(userAtom);

  return useQuery({
    // keep-comment: same key as friendsAtom, so the pickers and the friends screen share one cache entry
    queryKey: queryKeys.friends.list(authUser?.id),
    queryFn: getFriends,
    enabled,
    staleTime: FRIENDS_STALE_TIME,
  });
}
