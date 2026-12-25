// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { removeFromWishlistAtom, userWishlistAtom } from "@/atoms/user-atoms";
import ErrorScreen from "@/components/status/error-screen";
import LoadingIndicator from "@/components/status/loading-indicator";
import UserTrailCollection from "@/components/user/user-trail-collection";
import { useSavedTrailError } from "@/hooks/trail/useSavedTrailError";
import { MaterialIcons } from "@expo/vector-icons";
import { useAtom } from "jotai";
import { useTheme } from "react-native-paper";
import { useTranslation } from "react-i18next";

export default function WishlistScreen() {
  const theme = useTheme();
  const { t } = useTranslation();
  const [{ data, isLoading, isError, error, refetch }] = useAtom(userWishlistAtom);
  const [removeUserWishlist] = useAtom(removeFromWishlistAtom);
  const onError = useSavedTrailError();

  if (isLoading) {
    return <LoadingIndicator />;
  }

  // A failed refetch keeps the cached data, so the error screen is only for having nothing to show. keep-comment: refetch-error semantics
  if (isError && !data) {
    return <ErrorScreen error={error} onRetry={refetch} />;
  }

  const handleDelete = (trailIdentifier: string) => {
    removeUserWishlist.mutate(trailIdentifier, { onError });
  };

  return (
    <UserTrailCollection
      title={t("collection.wishlist.title")}
      emptyState={{
        icon: "star",
        titleKey: "emptyState.wishlist.title",
        bodyKey: "emptyState.wishlist.body",
        stepKeys: ["emptyState.wishlist.open", "emptyState.wishlist.tap", "emptyState.savedHere"],
      }}
      onDelete={handleDelete}
      trails={data ?? []}
      icon={<MaterialIcons name="star" size={24} color={theme.colors.tertiary} />}
    />
  );
}
