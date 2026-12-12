// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import TabScreen from "@/components/layout/tab-screen";
import ErrorView from "@/components/status/error-view";
import type { CityArea } from "@/data/types";
import LoadingIndicator from "@/components/status/loading-indicator";
import { useAreas } from "@/hooks/area/useAreas";
import { useOnFirstLoad } from "@/hooks/useOnFirstLoad";
import { track } from "@/services/analytics";
import { logger } from "@/services/logger";
import { DEFAULT_AREA_FILTERS, areaMunicipalities, groupAreas } from "@/utils/area/area-list";
import { guardedNavigate } from "@/utils/navigation";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { Text, useTheme } from "react-native-paper";
import AreaFilterBar from "./area-filter-bar";
import AreaRow from "./area-row";
import { AreaStackRoutes } from "./area-routes";

interface Props {
  routes: AreaStackRoutes;
}

type Row = { kind: "heading"; title: string; count: number } | { kind: "area"; area: CityArea; first: boolean };

export default function AreaList({ routes }: Props) {
  const theme = useTheme();
  const { t } = useTranslation();
  const { data: areas, isPending, isError, error, refetch, hasPosition } = useAreas();
  const [filters, setFilters] = useState(DEFAULT_AREA_FILTERS);

  // keep-comment: for the first list shown; the position's list and refetches replace it later
  useOnFirstLoad(areas, (loaded) => {
    track("area.list_viewed", { sort: hasPosition ? "distance" : "popularity", count: loaded.length });
    if (loaded.length === 0) logger.warn("Area list loaded empty", { hasPosition });
  });
  const otherMunicipality = t("area.otherMunicipality");
  const rows = useMemo(
    () =>
      groupAreas(areas ?? [], filters, otherMunicipality).flatMap((group): Row[] => [
        ...(group.title ? [{ kind: "heading" as const, title: group.title, count: group.areas.length }] : []),
        ...group.areas.map((area, index) => ({ kind: "area" as const, area, first: index === 0 })),
      ]),
    [areas, filters, otherMunicipality],
  );
  const municipalities = useMemo(() => areaMunicipalities(areas ?? []), [areas]);

  if (isPending) {
    return <LoadingIndicator />;
  }

  // keep-comment: a failed refetch keeps the cached data, so the error screen is only for having nothing to show
  if (isError && !areas) {
    return <ErrorView error={error} onRetry={refetch} />;
  }

  const openArea = (identifier: string) =>
    guardedNavigate(() => router.navigate({ pathname: routes.detail, params: { identifier } }));

  return (
    <TabScreen
      testID="area-list"
      contentContainerStyle={s.content}
      data={rows}
      keyExtractor={(row) => (row.kind === "heading" ? `heading-${row.title}` : row.area.identifier)}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={
        <View style={s.header}>
          <AreaFilterBar
            filters={filters}
            municipalities={municipalities}
            hasPosition={hasPosition}
            onChange={setFilters}
          />
        </View>
      }
      renderItem={({ item }) =>
        item.kind === "heading" ? (
          <Text style={[s.group, { color: theme.colors.onSurfaceVariant }]}>
            {item.title} · {item.count}
          </Text>
        ) : (
          <View style={!item.first && s.spaced}>
            <AreaRow area={item.area} onPress={openArea} />
          </View>
        )
      }
      ListEmptyComponent={
        <Text testID="area-list-empty" style={[s.empty, { color: theme.colors.onSurfaceVariant }]}>
          {t("area.noMatches")}
        </Text>
      }
    />
  );
}

const s = StyleSheet.create({
  content: {
    paddingBottom: 24,
    paddingHorizontal: 10,
  },
  header: {
    paddingBottom: 12,
  },
  group: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 13,
    textTransform: "uppercase",
    letterSpacing: 0.5,
    paddingTop: 12,
    paddingBottom: 6,
  },
  spaced: {
    marginTop: 8,
  },
  empty: {
    textAlign: "center",
    paddingVertical: 24,
    fontSize: 14,
  },
});
