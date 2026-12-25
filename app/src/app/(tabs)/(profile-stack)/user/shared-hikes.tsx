// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { getIncomingSharedHike } from "@/api/shared-hikes";
import { incomingSharedHikesAtom } from "@/atoms/friends-atoms";
import EmptyStateCard from "@/components/status/empty-state-card";
import ErrorScreen from "@/components/status/error-screen";
import { guardedNavigate } from "@/utils/navigation";
import { router } from "expo-router";
import { HikeFilterModal } from "@/components/hike/hike-filter-modal";
import ListHeaderActions, { SortField } from "@/components/layout/list-header-actions";
import ListSection from "@/components/layout/list-section";
import TabScreen from "@/components/layout/tab-screen";
import LoadingIndicator from "@/components/status/loading-indicator";
import IncomingHikeRow from "@/components/shared-hike/incoming-hike-row";
import IncomingSharedHikeModal from "@/components/shared-hike/incoming-shared-hike-modal";
import SharedHikeRow from "@/components/shared-hike/shared-hike-row";
import SharedHikeStatsBanner from "@/components/shared-hike/shared-hike-stats-banner";
import { SCREEN_PADDING } from "@/constants/constants";
import { SharedHike } from "@/data/types";
import { HikeAccessors, HikeSortOption, useHikeFilters } from "@/hooks/hike/useHikeFilters";
import { useSharedHikeMutations } from "@/hooks/shared-hikes/useSharedHikeMutations";
import { useSharedHikes } from "@/hooks/shared-hikes/useSharedHikes";
import { SHARED_HIKES_STALE_TIME } from "@/constants/cache";
import { queryKeys } from "@/constants/query-keys";
import { skipToken, useQuery } from "@tanstack/react-query";
import { useAtom } from "jotai";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet } from "react-native";
import { Divider, Icon, useTheme } from "react-native-paper";
import { countSet } from "@/utils/count-set";

const ACCESSORS: HikeAccessors<SharedHike> = {
  name: (h) => h.hikeName,
  length: (h) => h.hikeLength,
  duration: (h) => h.duration,
  date: (h) => h.sharedAt,
  sharedBy: (h) => h.sharedByName,
};

const SORT_FIELDS: SortField[] = [
  { key: "name", labelKey: "filter.fieldName" },
  // keep-comment: here the date is when the hike was shared
  { key: "date", labelKey: "filter.fieldShared", defaultDirection: "desc" },
  { key: "length", labelKey: "filter.fieldLength" },
  { key: "duration", labelKey: "filter.fieldDuration" },
];

export default function SharedHikesScreen() {
  const theme = useTheme();
  const { t } = useTranslation();
  const { acceptMutation, rejectMutation } = useSharedHikeMutations();
  const answering = acceptMutation.isPending || rejectMutation.isPending;
  const [filterModalVisible, setFilterModalVisible] = useState(false);
  const [selectedIncomingId, setSelectedIncomingId] = useState<string | null>(null);
  const [incomingDetailVisible, setIncomingDetailVisible] = useState(false);
  const [{ data: incomingRequests, isPending: incomingPending, isError: incomingError, refetch: refetchIncoming }] =
    useAtom(incomingSharedHikesAtom);

  const {
    data: incomingHikeDetail,
    isLoading: incomingDetailLoading,
    isError: incomingDetailError,
  } = useQuery({
    queryKey: queryKeys.sharedHikes.incomingDetail(selectedIncomingId),
    queryFn: selectedIncomingId ? () => getIncomingSharedHike(selectedIncomingId) : skipToken,
    staleTime: SHARED_HIKES_STALE_TIME,
  });

  const { data: hikes, isLoading, isError: getSharedHikesError, error, refetch } = useSharedHikes();

  // keep-comment: received hikes only; incoming requests are an action list with their own order
  const {
    filteredHikes,
    filters,
    updateFilter,
    updateRangeFilter,
    clearFilters,
    sortBy,
    setSortBy,
    sharedByNames,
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

  if (isLoading || incomingPending) {
    return <LoadingIndicator />;
  }

  // A failed refetch keeps the cached data, so the error screen is only for having nothing to show. keep-comment: refetch-error semantics
  if (getSharedHikesError && !hikes) {
    return <ErrorScreen error={error} onRetry={refetch} />;
  }

  return (
    <>
      <TabScreen
        header={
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
            title={t("hike.sharedHikesTitle")}
            icon={<Icon source="hiking" size={24} color={theme.colors.onSurfaceVariant} />}
          />
        }
        showsVerticalScrollIndicator={false}
        contentContainerStyle={s.content}
      >
        {hikes && totalCount > 0 && <SharedHikeStatsBanner hikes={hikes} />}

        {!incomingError && incomingRequests.length > 0 && (
          <>
            <ListSection
              icon="map-marker-plus"
              title={t("friends.incomingCount", { count: incomingRequests.length })}
              subtitle={t("hike.tapBeforeDeciding")}
              items={incomingRequests}
              keyOf={(hike) => hike.hikeIdentifier}
              renderItem={(hike) => (
                <IncomingHikeRow
                  hike={hike}
                  onOpen={() => {
                    setSelectedIncomingId(hike.hikeIdentifier);
                    setIncomingDetailVisible(true);
                  }}
                  onAccept={() => acceptMutation.mutate(hike.hikeIdentifier)}
                  onReject={() => rejectMutation.mutate(hike.hikeIdentifier)}
                  disabled={answering}
                />
              )}
            />
            <Divider />
          </>
        )}

        {incomingError && (
          <ListSection
            icon="account-arrow-down"
            title={t("friends.incomingTitle")}
            items={incomingRequests}
            keyOf={(hike) => hike.hikeIdentifier}
            renderItem={() => null}
            isError
            errorText={t("friends.incomingError")}
            onRetry={() => refetchIncoming()}
          />
        )}

        {/* keep-comment: gives way to the requests, which are what to act on */}
        {totalCount === 0 && (incomingError || incomingRequests.length === 0) && (
          <EmptyStateCard
            icon="account-group"
            titleKey="emptyState.shared.title"
            bodyKey="emptyState.shared.body"
            stepKeys={["emptyState.shared.addFriend", "emptyState.shared.friendShares", "emptyState.shared.accept"]}
            action={{
              labelKey: "profile.friends",
              onPress: () => guardedNavigate(() => router.navigate("/(tabs)/(profile-stack)/user/friends")),
            }}
          />
        )}

        {totalCount > 0 && (
          <ListSection
            icon="routes"
            title={t("hike.receivedHikes")}
            items={filteredHikes}
            keyOf={(hike) => hike.hikeIdentifier}
            renderItem={(hike) => <SharedHikeRow hike={hike} />}
            emptyText={t("hike.noResults")}
            previewCount={Infinity}
          />
        )}
      </TabScreen>
      <IncomingSharedHikeModal
        visible={incomingDetailVisible}
        sharedHike={incomingHikeDetail ?? null}
        isLoading={incomingDetailLoading}
        isError={incomingDetailError}
        onDismiss={() => {
          setIncomingDetailVisible(false);
          setSelectedIncomingId(null);
        }}
        onAccept={() => {
          if (selectedIncomingId) acceptMutation.mutate(selectedIncomingId);
          setIncomingDetailVisible(false);
          setSelectedIncomingId(null);
        }}
        onReject={() => {
          if (selectedIncomingId) rejectMutation.mutate(selectedIncomingId);
          setIncomingDetailVisible(false);
          setSelectedIncomingId(null);
        }}
        isPending={answering}
      />
      <HikeFilterModal
        visible={filterModalVisible}
        onClose={() => setFilterModalVisible(false)}
        filters={filters}
        sharedByNames={sharedByNames}
        ranges={ranges}
        onUpdateFilter={updateFilter}
        onUpdateRangeFilter={updateRangeFilter}
        onClearFilters={clearFilters}
      />
    </>
  );
}

const s = StyleSheet.create({
  content: {
    paddingTop: 16,
    paddingBottom: 32,
    paddingHorizontal: SCREEN_PADDING,
    gap: 10,
  },
});
