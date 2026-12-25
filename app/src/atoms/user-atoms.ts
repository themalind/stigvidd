// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import {
  addToUserFavorite,
  addToUserWishlist,
  getStigViddUser,
  getUserFavorites,
  getUserWishlist,
  removeUserFavorite,
  removeUserWishlist,
} from "@/api/users";
import { UserFavoritesTrail, UserWishlistTrail } from "@/data/types";
import { retryUnlessAuthFailure } from "@/api/core/unauthorized";
import { atomWithMutation, atomWithQuery, queryClientAtom } from "jotai-tanstack-query";
import { CURRENT_USER_STALE_TIME, USER_LIST_STALE_TIME } from "@/constants/cache";
import { queryKeys } from "@/constants/query-keys";
import type { QueryKey } from "@tanstack/react-query";
import { userAtom } from "./auth-atoms";

export const stigviddUserAtom = atomWithQuery((get) => {
  const user = get(userAtom);
  const subjectId = user?.id;

  return {
    queryKey: queryKeys.user.current(subjectId),
    queryFn: async () => {
      return getStigViddUser();
    },
    enabled: !!subjectId,
    retry: retryUnlessAuthFailure,
    staleTime: CURRENT_USER_STALE_TIME,
  };
});

export const userFavoritesAtom = atomWithQuery((get) => {
  const user = get(userAtom);

  return {
    queryKey: queryKeys.user.favorites(user?.id),
    queryFn: async () => {
      return getUserFavorites();
    },
    enabled: !!user,
    staleTime: USER_LIST_STALE_TIME,
  };
});

export const userWishlistAtom = atomWithQuery((get) => {
  const user = get(userAtom);

  return {
    queryKey: queryKeys.user.wishlist(user?.id),
    queryFn: async () => {
      return getUserWishlist();
    },
    enabled: !!user,
    staleTime: USER_LIST_STALE_TIME,
  };
});

type SavedTrail = UserFavoritesTrail | UserWishlistTrail;

interface SavedTrailMutation {
  name: string;
  listKey: (userId?: string) => QueryKey;
  send: (trailIdentifier: string) => Promise<unknown>;
  change: (trails: SavedTrail[], trailIdentifier: string) => SavedTrail[];
}

// Changes the cached list at once, and puts it back if the request fails.
function savedTrailMutationAtom({ name, listKey, send, change }: SavedTrailMutation) {
  return atomWithMutation((get) => {
    const queryClient = get(queryClientAtom);
    const queryKey = listKey(get(userAtom)?.id);

    return {
      mutationKey: [name],
      mutationFn: (trailIdentifier: string) => send(trailIdentifier),
      onMutate: async (trailIdentifier: string) => {
        // keep-comment: or a refetch in flight overwrites the optimistic list
        await queryClient.cancelQueries({ queryKey });
        const previous = queryClient.getQueryData<SavedTrail[]>(queryKey);
        queryClient.setQueryData<SavedTrail[]>(queryKey, (trails) => trails && change(trails, trailIdentifier));
        return { previous };
      },
      onError: (_error, _trailIdentifier, context: { previous?: SavedTrail[] } | undefined) => {
        if (context?.previous) queryClient.setQueryData(queryKey, context.previous);
      },
      onSettled: () => void queryClient.invalidateQueries({ queryKey }),
    };
  });
}

const withTrail = (trails: SavedTrail[], identifier: string) =>
  trails.some((trail) => trail.identifier === identifier) ? trails : [...trails, { identifier } as SavedTrail];

const withoutTrail = (trails: SavedTrail[], identifier: string) =>
  trails.filter((trail) => trail.identifier !== identifier);

export const addToFavoritesAtom = savedTrailMutationAtom({
  name: "addToFavorites",
  listKey: queryKeys.user.favorites,
  send: addToUserFavorite,
  change: withTrail,
});

export const removeFromFavoritesAtom = savedTrailMutationAtom({
  name: "removeFromFavorites",
  listKey: queryKeys.user.favorites,
  send: removeUserFavorite,
  change: withoutTrail,
});

export const addToWishlistAtom = savedTrailMutationAtom({
  name: "addToWishlist",
  listKey: queryKeys.user.wishlist,
  send: addToUserWishlist,
  change: withTrail,
});

export const removeFromWishlistAtom = savedTrailMutationAtom({
  name: "removeFromWishlist",
  listKey: queryKeys.user.wishlist,
  send: removeUserWishlist,
  change: withoutTrail,
});
