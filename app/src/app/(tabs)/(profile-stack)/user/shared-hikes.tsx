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
import LoadingIndicator from "@/components/status/loading-indicator";
import IncomingSharedHikeModal from "@/components/shared-hike/incoming-shared-hike-modal";
import SharedHikeRow from "@/components/shared-hike/shared-hike-row";
import SharedHikeStatsBanner from "@/components/shared-hike/shared-hike-stats-banner";
import { BORDER_RADIUS, SCREEN_PADDING } from "@/constants/constants";
import { SharedHike } from "@/data/types";
import { HikeAccessors, HikeSortOption, useHikeFilters } from "@/hooks/hike/useHikeFilters";
import { useSharedHikeMutations } from "@/hooks/shared-hikes/useSharedHikeMutations";
import { useSharedHikes } from "@/hooks/shared-hikes/useSharedHikes";
import { Fontisto, MaterialCommunityIcons } from "@expo/vector-icons";
import { SHARED_HIKES_STALE_TIME } from "@/constants/cache";
import { skipToken, useQuery } from "@tanstack/react-query";
import { useAtom } from "jotai";
import { ComponentProps, type ComponentRef, useMemo, useState } from "react";
import BackToTopButton from "@/components/layout/back-to-top-button";
import { useBackToTop } from "@/hooks/useBackToTop";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Button, Divider, Icon, IconButton, Surface, Text, useTheme } from "react-native-paper";
import { countSet } from "@/utils/count-set";

const PREVIEW_COUNT = 5;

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
  const {
    ref: scrollViewRef,
    visible: showBackToTop,
    onScroll,
    scrollToTop,
  } = useBackToTop<ComponentRef<typeof ScrollView>>();
  const { t } = useTranslation();
  const { acceptMutation, rejectMutation } = useSharedHikeMutations();
  const [incomingExpanded, setIncomingExpanded] = useState(false);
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
    queryKey: ["incoming-hike-detail", selectedIncomingId],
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
          title={t("hike.sharedHikesTitle")}
          icon={<Icon source="hiking" size={24} color={theme.colors.onSurfaceVariant} />}
        />
      </View>
      <ScrollView
        ref={scrollViewRef}
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={s.scrollContent}
      >
        <View style={s.content}>
          {hikes && totalCount > 0 && <SharedHikeStatsBanner hikes={hikes} />}

          {!incomingError && incomingRequests.length > 0 && (
            <>
              <View style={s.section}>
                <SectionHeader
                  icon="map-marker-plus"
                  label={t("friends.incomingCount", { count: incomingRequests.length })}
                  color={theme.colors.onSurfaceVariant}
                  subtitle={t("hike.tapBeforeDeciding")}
                />
                <Surface style={[s.card, { backgroundColor: theme.colors.surface }]} elevation={0}>
                  <View style={s.cardInner}>
                    {(incomingExpanded ? incomingRequests : incomingRequests.slice(0, PREVIEW_COUNT)).map(
                      (req, i, arr) => (
                        <View key={req.hikeIdentifier}>
                          <Pressable
                            accessibilityRole="button"
                            style={({ pressed }) => [s.row, pressed && { opacity: 0.7 }]}
                            onPress={() => {
                              setSelectedIncomingId(req.hikeIdentifier);
                              setIncomingDetailVisible(true);
                            }}
                          >
                            <View style={[s.iconCircle, { backgroundColor: theme.colors.secondaryContainer }]}>
                              <Fontisto name="map" size={15} color={theme.colors.secondary} />
                            </View>
                            <View style={s.rowLeft}>
                              <Text style={s.rowName} variant="bodyLarge" numberOfLines={1}>
                                {req.hikeName}
                              </Text>
                              <Text variant="bodySmall" style={{ color: theme.colors.secondary }}>
                                {t("hike.sharedByLabel", { name: req.sharedByName ?? t("hike.deletedUser") })}
                              </Text>
                            </View>
                            <View style={s.rowActions}>
                              <IconButton
                                hitSlop={16}
                                accessibilityLabel={t("hike.accept")}
                                icon="check-circle-outline"
                                size={30}
                                iconColor={theme.colors.primary}
                                onPress={() => acceptMutation.mutate(req.hikeIdentifier)}
                                disabled={acceptMutation.isPending || rejectMutation.isPending}
                                style={s.actionButton}
                              />
                              <IconButton
                                hitSlop={16}
                                accessibilityLabel={t("hike.reject")}
                                icon="close-circle-outline"
                                size={30}
                                iconColor={theme.colors.error}
                                onPress={() => rejectMutation.mutate(req.hikeIdentifier)}
                                disabled={acceptMutation.isPending || rejectMutation.isPending}
                                style={s.actionButton}
                              />
                            </View>
                          </Pressable>
                          {i < arr.length - 1 && (
                            <View style={[s.divider, { backgroundColor: theme.colors.outlineVariant }]} />
                          )}
                        </View>
                      ),
                    )}
                    {incomingRequests.length > PREVIEW_COUNT && (
                      <Button mode="text" onPress={() => setIncomingExpanded((v) => !v)} style={s.showMoreButton}>
                        {incomingExpanded
                          ? t("friends.showLess")
                          : t("friends.showAll", { count: incomingRequests.length })}
                      </Button>
                    )}
                  </View>
                </Surface>
              </View>
              <Divider />
            </>
          )}

          {incomingError && (
            <View style={s.section}>
              <SectionHeader
                icon="account-arrow-down"
                label={t("friends.incomingTitle")}
                color={theme.colors.onSurfaceVariant}
              />
              <Surface style={[s.card, { backgroundColor: theme.colors.surface }]} elevation={0}>
                <View style={s.cardInner}>
                  <EmptyState text={t("friends.incomingError")} />
                  <Button mode="text" onPress={() => refetchIncoming()} style={s.showMoreButton}>
                    {t("common.retry")}
                  </Button>
                </View>
              </Surface>
            </View>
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
            <View style={s.section}>
              <SectionHeader icon="routes" label={t("hike.receivedHikes")} color={theme.colors.onSurfaceVariant} />
              <View style={[s.card, { backgroundColor: theme.colors.surface }]}>
                <View style={s.cardInner}>
                  {filteredHikes.length === 0 && <EmptyState text={t("hike.noResults")} />}
                  {filteredHikes.map((hike, index) => (
                    <View key={hike.hikeIdentifier}>
                      <SharedHikeRow hike={hike} />
                      {index < filteredHikes.length - 1 && (
                        <View style={[s.divider, { backgroundColor: theme.colors.outlineVariant }]} />
                      )}
                    </View>
                  ))}
                </View>
              </View>
            </View>
          )}
        </View>
      </ScrollView>
      <BackToTopButton visible={showBackToTop} onPress={scrollToTop} />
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
        isPending={acceptMutation.isPending || rejectMutation.isPending}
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
    </View>
  );
}

function SectionHeader({
  icon,
  label,
  color,
  subtitle,
}: {
  icon: ComponentProps<typeof MaterialCommunityIcons>["name"];
  label: string;
  color: string;
  subtitle?: string;
}) {
  return (
    <View style={s.sectionHeader}>
      <View style={s.sectionHeaderRow}>
        <MaterialCommunityIcons name={icon} size={18} color={color} />
        <Text variant="titleSmall" style={[s.sectionLabel, { color }]}>
          {label}
        </Text>
      </View>
      {subtitle && (
        <Text variant="bodySmall" style={s.sectionSubtitle}>
          {subtitle}
        </Text>
      )}
    </View>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <Text variant="bodyMedium" style={s.emptyText}>
      {text}
    </Text>
  );
}

const s = StyleSheet.create({
  screen: {
    flex: 1,
  },
  stickyHeader: {
    paddingTop: 8,
    paddingBottom: 8,
  },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: BORDER_RADIUS,
    justifyContent: "center",
    alignItems: "center",
  },
  scrollContent: {
    paddingTop: 8,
    paddingBottom: 32,
    gap: 5,
  },
  content: {
    paddingHorizontal: SCREEN_PADDING,
    gap: 10,
  },
  sectionHeader: {
    gap: 2,
    paddingHorizontal: 4,
  },
  sectionHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  sectionLabel: {
    fontWeight: "600",
    alignSelf: "flex-start",
    letterSpacing: 0.3,
  },
  sectionSubtitle: {
    opacity: 0.6,
    paddingHorizontal: 2,
  },
  section: {
    gap: 8,
  },
  card: {
    borderRadius: BORDER_RADIUS,
  },
  cardInner: {
    borderRadius: BORDER_RADIUS,
    overflow: "hidden",
    paddingVertical: 4,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 14,
  },
  rowLeft: {
    flex: 1,
  },
  rowName: {
    fontWeight: "600",
  },
  rowActions: {
    flexDirection: "row",
  },
  actionButton: {
    margin: 0,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: 16,
  },
  emptyText: {
    textAlign: "center",
    paddingVertical: 20,
    paddingHorizontal: 16,
    opacity: 0.55,
  },
  showMoreButton: {
    marginBottom: 8,
  },
});
