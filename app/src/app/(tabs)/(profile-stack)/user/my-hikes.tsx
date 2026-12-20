// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import NoMatches from "@/components/status/no-matches";
import EmptyStateCard from "@/components/status/empty-state-card";
import ErrorView from "@/components/status/error-view";
import { HikeFilterModal } from "@/components/hike/hike-filter-modal";
import RouteThumbnail from "@/components/hike/route-thumbnail";
import ListHeaderActions, { SortField } from "@/components/layout/list-header-actions";
import LoadingIndicator from "@/components/status/loading-indicator";
import HikeStatsBanner from "@/components/user/hike-stats-banner";
import { BORDER_RADIUS, SCREEN_PADDING } from "@/constants/constants";
import { Hike } from "@/data/types";
import { HikeAccessors, HikeSortOption, useHikeFilters } from "@/hooks/hike/useHikeFilters";
import { useMyHikes } from "@/hooks/hike/useMyHikes";
import { formatDate } from "@/utils/format/format-date";
import FormattedTime from "@/utils/format/format-time-from-ms";
import { countSet } from "@/utils/count-set";
import { guardedNavigate } from "@/utils/navigation";
import { router } from "expo-router";
import { memo, useCallback, useMemo, useState } from "react";
import BackToTopButton from "@/components/layout/back-to-top-button";
import { useBackToTop } from "@/hooks/useBackToTop";
import { useTranslation } from "react-i18next";
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import { Icon, Text, useTheme } from "react-native-paper";

// keep-comment: module level, or the hook's memos recompute every render
const ACCESSORS: HikeAccessors<Hike> = {
  name: (h) => h.name,
  length: (h) => h.hikeLength,
  duration: (h) => h.duration,
  date: (h) => h.createdAt,
};

const SORT_FIELDS: SortField[] = [
  { key: "name", labelKey: "filter.fieldName" },
  { key: "date", labelKey: "filter.fieldDate", defaultDirection: "desc" },
  { key: "length", labelKey: "filter.fieldLength" },
  { key: "duration", labelKey: "filter.fieldDuration" },
];

interface HikeRowProps {
  hike: Hike;
  onPress: (hike: Hike) => void;
}

const HikeRow = memo(function HikeRow({ hike, onPress }: HikeRowProps) {
  const theme = useTheme();

  return (
    <Pressable
      accessibilityRole="button"
      style={[s.hikePressable, { backgroundColor: theme.colors.surface }]}
      onPress={() => onPress(hike)}
    >
      <View style={s.hikeItem}>
        <RouteThumbnail coordinates={hike.coordinates} identifier={hike.identifier} />
        <View style={s.flex}>
          <Text style={s.name} numberOfLines={1}>
            {hike.name}
          </Text>
          <View style={s.info}>
            <Text>{hike.hikeLength} km</Text>
            <Text>{FormattedTime(hike.duration)}</Text>
            <Text style={s.date}>{formatDate(hike.createdAt)}</Text>
          </View>
        </View>
        <Icon source="chevron-right" size={20} />
      </View>
    </Pressable>
  );
});

export default function MyHikesScreen() {
  const theme = useTheme();
  const { ref: listRef, visible: showBackToTop, onScroll, scrollToTop } = useBackToTop<FlatList<Hike>>();
  const { t } = useTranslation();
  const [filterModalVisible, setFilterModalVisible] = useState(false);

  const { data: hikes, isLoading, isError, error, refetch } = useMyHikes();

  const {
    filteredHikes,
    filters,
    updateFilter,
    updateRangeFilter,
    clearFilters,
    sortBy,
    setSortBy,
    totalCount,
    filteredCount,
    searchQuery,
    setSearchQuery,
    ranges,
  } = useHikeFilters(hikes, ACCESSORS);

  // keep-comment: a range counts once though it is stored as two keys
  const activeFilterCount = useMemo(() => {
    const { minLength, maxLength, minDuration, maxDuration, ...rest } = filters;
    return (
      countSet(rest) +
      (minLength !== undefined || maxLength !== undefined ? 1 : 0) +
      (minDuration !== undefined || maxDuration !== undefined ? 1 : 0)
    );
  }, [filters]);

  const openHike = useCallback(
    (selected: Hike) =>
      guardedNavigate(() =>
        router.navigate({
          pathname: "/(tabs)/(profile-stack)/hike/[identifier]",
          params: { identifier: selected.identifier },
        }),
      ),
    [],
  );

  const renderHike = useCallback(({ item }: { item: Hike }) => <HikeRow hike={item} onPress={openHike} />, [openHike]);

  if (isLoading) {
    return <LoadingIndicator />;
  }

  // A failed refetch keeps the cached data, so the error screen is only for having nothing to show. keep-comment: refetch-error semantics
  if (isError && !hikes) {
    return <ErrorView error={error} onRetry={refetch} />;
  }

  return (
    <View style={[s.screen, { backgroundColor: theme.colors.background }]}>
      <View style={s.stickyHeader}>
        <ListHeaderActions
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={t("hike.searchPlaceholder")}
          sortFields={SORT_FIELDS}
          sortBy={sortBy}
          onSortChange={(v) => setSortBy(v as HikeSortOption)}
          onOpenFilters={() => setFilterModalVisible(true)}
          activeFilterCount={activeFilterCount}
          showingLabel={t("hike.showing", { count: totalCount, shown: filteredCount })}
          onClearFilters={clearFilters}
          showActions={totalCount > 0}
          title={t("hike.myHikesTitle")}
          icon={<Icon source="hiking" size={24} color={theme.colors.tertiary} />}
        />
      </View>
      <FlatList
        ref={listRef}
        onScroll={onScroll}
        scrollEventThrottle={16}
        data={filteredHikes}
        renderItem={renderHike}
        keyExtractor={(item) => item.identifier}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={s.listContent}
        // keep-comment: every row parses its route, so windowing keeps a long list off the first paint
        initialNumToRender={8}
        maxToRenderPerBatch={8}
        windowSize={5}
        updateCellsBatchingPeriod={50}
        removeClippedSubviews
        ListHeaderComponent={hikes && totalCount > 0 ? <HikeStatsBanner hikes={hikes} /> : undefined}
        ListEmptyComponent={
          totalCount === 0 ? (
            <EmptyStateCard
              icon="hiking"
              titleKey="home.getStartedNoHikesTitle"
              bodyKey="home.getStartedNoHikesBody"
              stepKeys={["emptyState.myHikes.start", "emptyState.myHikes.save", "emptyState.myHikes.saved"]}
              action={{
                labelKey: "home.getStartedNoHikesAction",
                onPress: () => guardedNavigate(() => router.navigate("/(tabs)/(profile-stack)/user/create-hike")),
              }}
            />
          ) : (
            <NoMatches title={t("hike.noResults")} hint={t("trailList.noResultsHint")} />
          )
        }
      />
      <BackToTopButton visible={showBackToTop} onPress={scrollToTop} />
      <HikeFilterModal
        visible={filterModalVisible}
        onClose={() => setFilterModalVisible(false)}
        filters={filters}
        sharedByNames={[]}
        ranges={ranges}
        onUpdateFilter={updateFilter}
        onUpdateRangeFilter={updateRangeFilter}
        onClearFilters={clearFilters}
      />
    </View>
  );
}

const s = StyleSheet.create({
  screen: {
    flex: 1,
  },
  hikePressable: {
    padding: 10,
    borderRadius: BORDER_RADIUS,
  },
  hikeItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  flex: {
    flex: 1,
  },
  name: {
    fontFamily: "Inter_600SemiBold",
  },
  info: {
    flexDirection: "row",
    gap: 12,
    marginTop: 2,
  },
  date: {
    marginLeft: "auto",
    opacity: 0.6,
  },
  stickyHeader: {
    paddingTop: 8,
    paddingBottom: 16,
  },
  // keep-comment: the stats banner breaks back out of this padding
  listContent: {
    paddingHorizontal: SCREEN_PADDING,
    paddingBottom: 20,
    gap: 10,
  },
});
