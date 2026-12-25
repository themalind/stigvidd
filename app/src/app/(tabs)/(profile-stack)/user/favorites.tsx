// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { removeFromFavoritesAtom, userFavoritesAtom } from "@/atoms/user-atoms";
import ErrorScreen from "@/components/status/error-screen";
import LoadingIndicator from "@/components/status/loading-indicator";
import UserTrailCollection from "@/components/user/user-trail-collection";
import { useSavedTrailError } from "@/hooks/trail/useSavedTrailError";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { useTheme } from "react-native-paper";

export default function FavoritesScreen() {
  const theme = useTheme();
  const { t } = useTranslation();
  const [{ data, isLoading, isError, error, refetch }] = useAtom(userFavoritesAtom);
  const [removeFromFavorite] = useAtom(removeFromFavoritesAtom);
  const onError = useSavedTrailError();

  if (isLoading) {
    return <LoadingIndicator />;
  }

  // A failed refetch keeps the cached data, so the error screen is only for having nothing to show. keep-comment: refetch-error semantics
  if (isError && !data) {
    return <ErrorScreen error={error} onRetry={refetch} />;
  }

  const handleDelete = (trailIdentifier: string) => {
    removeFromFavorite.mutate(trailIdentifier, { onError });
  };

  return (
    <UserTrailCollection
      title={t("collection.favorites.title")}
      emptyState={{
        icon: "cards-heart",
        titleKey: "emptyState.favorites.title",
        bodyKey: "emptyState.favorites.body",
        stepKeys: ["emptyState.favorites.open", "emptyState.favorites.tap", "emptyState.savedHere"],
      }}
      onDelete={handleDelete}
      trails={data ?? []}
      icon={<MaterialCommunityIcons name="cards-heart" size={24} color={theme.colors.tertiary} />}
    />
  );
}
