// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import ExampleImageOverlay from "@/components/media/example-image-overlay";
import { BORDER_RADIUS, SCREEN_PADDING } from "@/constants/constants";
import { UserFavoritesTrail, UserWishlistTrail } from "@/data/types";
import { SortOption, useTrailFilters } from "@/hooks/trail/useTrailFilters";
import { useRealUserLocation } from "@/hooks/location/useUserLocation";
import { classificationParser } from "@/utils/classification-parser";
import { formatDistanceKm } from "@/utils/format/format-distance";
import { getDifficultyIcon } from "@/components/display/difficulty-icon";
import { countSet } from "@/utils/count-set";
import { guardedNavigate } from "@/utils/navigation";
import { Entypo } from "@expo/vector-icons";
import { Image } from "expo-image";
import { router } from "expo-router";
import { type ComponentRef, useMemo, useState } from "react";
import BackToTopButton from "@/components/layout/back-to-top-button";
import { useBackToTop } from "@/hooks/useBackToTop";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Divider, Text, useTheme } from "react-native-paper";
import ListHeaderActions from "@/components/layout/list-header-actions";
import { Rating } from "../review/rating";
import { TrailFilterModal } from "../trail/trail-list/trail-filter-modal";

interface UserTrailCollectionProps {
  title: string;
  noTrailsSavedInfo: string;
  trails: UserFavoritesTrail[] | UserWishlistTrail[];
  onDelete: (identifier: string) => void;
  icon?: React.ReactNode;
}

export default function UserTrailCollection({
  title,
  trails,
  noTrailsSavedInfo,
  onDelete,
  icon,
}: UserTrailCollectionProps) {
  const theme = useTheme();
  const {
    ref: scrollViewRef,
    visible: showBackToTop,
    onScroll,
    scrollToTop,
  } = useBackToTop<ComponentRef<typeof ScrollView>>();
  const { t } = useTranslation();
  // keep-comment: null without a real fix, which hides distances, the distance sort and "near me"
  const userLocation = useRealUserLocation();

  const {
    filteredTrails,
    filters,
    updateFilter,
    updateLengthFilter,
    clearFilters,
    sortBy,
    setSortBy,
    cities,
    classifications,
    totalCount,
    filteredCount,
    searchQuery,
    setSearchQuery,
  } = useTrailFilters(trails, userLocation);

  const [filterModalVisible, setFilterModalVisible] = useState(false);

  const isEmpty = totalCount === 0;

  // keep-comment: length counts once though two keys; maxDistance modifies "near me" and is not a filter
  const activeFilterCount = useMemo(() => {
    const { minLength, maxLength, maxDistance, ...rest } = filters;
    const hasLengthRange = minLength !== undefined || maxLength !== undefined;
    return countSet(rest) + (hasLengthRange ? 1 : 0);
  }, [filters]);

  const sortFields = useMemo(
    () => [
      { key: "name", labelKey: "filter.fieldName" },
      { key: "length", labelKey: "filter.fieldLength" },
      { key: "rating", labelKey: "filter.fieldRating", defaultDirection: "desc" as const },
      ...(userLocation ? [{ key: "distance", labelKey: "filter.fieldDistance" }] : []),
    ],
    [userLocation],
  );

  return (
    <View style={[s.wrapper, { backgroundColor: theme.colors.background }]}>
      <View style={s.stickyHeader}>
        <ListHeaderActions
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={t("collection.searchPlaceholder")}
          sortFields={sortFields}
          sortBy={sortBy}
          onSortChange={(v) => setSortBy(v as SortOption)}
          onOpenFilters={() => setFilterModalVisible(true)}
          activeFilterCount={activeFilterCount}
          showingLabel={t("trailList.showing", { count: totalCount, shown: filteredCount })}
          onClearFilters={clearFilters}
          showActions={!isEmpty}
          title={title}
          icon={icon}
        />
      </View>

      <ScrollView
        ref={scrollViewRef}
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[s.container]}
      >
        <View style={s.content}>
          {/* keep-comment: gives way to the result counter, which shares the line */}
          {!isEmpty && activeFilterCount === 0 && !searchQuery && (
            <Text variant="bodySmall" style={s.sectionSubtitle}>
              {t("collection.tapInfo")}
            </Text>
          )}
          {!isEmpty && <Divider bold={true} />}

          {filteredTrails.length ? (
            filteredTrails.map((trail) => {
              // keep-comment: optional index, since the API returns [] for a trail without images
              const imageUrl = trail.trailImages?.[0]?.imageUrl;
              return (
                <Pressable
                  key={trail.identifier}
                  accessibilityRole="button"
                  // keep-comment: VoiceOver cannot reach the cross nested inside the card, so the card offers the same action
                  accessibilityActions={[{ name: "delete", label: t("common.delete") }]}
                  onAccessibilityAction={({ nativeEvent }) => {
                    if (nativeEvent.actionName === "delete") onDelete(trail.identifier);
                  }}
                  onPress={() =>
                    guardedNavigate(() =>
                      router.navigate({
                        pathname: "/(tabs)/(profile-stack)/trail/[identifier]",
                        params: { identifier: trail.identifier },
                      }),
                    )
                  }
                >
                  <View style={s.trailContainer}>
                    {imageUrl ? (
                      <View>
                        <Image style={s.trailImage} source={imageUrl} contentFit="cover" />
                        <ExampleImageOverlay source={imageUrl} />
                      </View>
                    ) : null}
                    <View style={s.cardBody}>
                      <View style={s.titleRatingContainer}>
                        <Text style={s.trailName} numberOfLines={1}>
                          {trail.name}
                        </Text>
                        {trail.ratingResponse?.length ? (
                          <Rating ratings={trail.ratingResponse} starColor={theme.colors.tertiary} />
                        ) : null}
                      </View>
                      <View style={s.metaRow}>
                        <Text style={[s.metaText, s.metaLeft]} numberOfLines={1}>
                          {trail.city}
                        </Text>
                        <Text style={s.metaText}>{trail.trailLength} km</Text>
                      </View>

                      <View style={s.metaRow}>
                        <View style={[s.difficulty, s.metaLeft]}>
                          {trail.classification !== 0 && (
                            <>
                              <Text>{getDifficultyIcon(classificationParser(trail.classification))}</Text>
                              <Text style={s.metaText} numberOfLines={1}>
                                {classificationParser(trail.classification)}
                              </Text>
                            </>
                          )}
                        </View>
                        {trail.distanceKm != null && (
                          <Text style={s.metaText}>
                            {t("filter.distanceAway", { distance: formatDistanceKm(trail.distanceKm) })}
                          </Text>
                        )}
                      </View>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t("common.delete")}
                      onPress={() => onDelete(trail.identifier)}
                      style={s.trash}
                    >
                      <Entypo name="cross" size={24} color={theme.colors.onBackground} />
                    </Pressable>
                  </View>
                  <Divider bold={true} />
                </Pressable>
              );
            })
          ) : isEmpty ? (
            <View style={[s.noTrailMsgContainer, s.emptyCollection]}>
              <Text style={s.noTrailMsg}>{noTrailsSavedInfo}</Text>
            </View>
          ) : (
            <View style={s.noTrailMsgContainer}>
              <Text style={s.noTrailMsg}>{t("trailList.noResults")}</Text>
              <Text variant="bodySmall">{t("trailList.noResultsHint")}</Text>
            </View>
          )}
        </View>
      </ScrollView>
      <BackToTopButton visible={showBackToTop} onPress={scrollToTop} />
      <TrailFilterModal
        visible={filterModalVisible}
        onClose={() => setFilterModalVisible(false)}
        cities={cities}
        classifications={classifications}
        filters={filters}
        sortBy={sortBy}
        onUpdateSort={setSortBy}
        onUpdateFilter={updateFilter}
        onUpdateLengthFilter={updateLengthFilter}
        onClearFilters={clearFilters}
        hasLocation={userLocation != null}
        showSort={false}
      />
    </View>
  );
}

const s = StyleSheet.create({
  stickyHeader: {
    paddingTop: 8,
    paddingBottom: 16,
  },
  wrapper: {
    flex: 1,
  },
  container: {
    paddingTop: 0,
    paddingBottom: 32,
    gap: 16,
  },
  content: {
    paddingHorizontal: SCREEN_PADDING,
    gap: 0,
  },
  sectionSubtitle: {
    opacity: 0.6,
    paddingHorizontal: 2,
    marginBottom: 6,
  },
  trash: {
    alignSelf: "flex-start",
  },
  trailContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 8,
    paddingHorizontal: 5,
  },
  cardBody: {
    flex: 1,
    gap: 3,
  },
  titleRatingContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  trailName: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
    flex: 1,
    flexShrink: 1,
  },
  trailImage: {
    height: 72,
    aspectRatio: 0.7,
    borderRadius: BORDER_RADIUS,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  metaLeft: {
    flex: 1,
  },
  metaText: {
    fontSize: 12,
  },
  difficulty: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  noTrailMsgContainer: {
    justifyContent: "center",
    alignItems: "center",
    paddingTop: 24,
  },
  emptyCollection: {
    paddingTop: 72,
  },
  noTrailMsg: {
    fontSize: 15,
    textAlign: "center",
    paddingHorizontal: 20,
  },
});
