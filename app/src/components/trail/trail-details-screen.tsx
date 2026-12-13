// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { getTrailByIdentifier } from "@/api/trails";
import { useTrailCoordinates } from "@/hooks/trail/useTrailCoordinates";
import { useTrailObstacles } from "@/hooks/trail/useTrailObstacles";
import { Rating } from "@/components/review/rating";
import TrailReviewsContainer from "@/components/review/trail-reviews-container";
import ImageGallery from "@/components/trail/image-gallery";
import TrailDescription from "@/components/trail/trail-description";
import TrailContributionBar from "@/components/trail/trail-contribution-bar";
import TrailInfo from "@/components/trail/trail-info";
import TrailMap from "@/components/trail/trail-map";
import UserBar from "@/components/trail/user-action-bar/user-bar";
import { TRAIL_DETAIL_STALE_TIME } from "@/constants/cache";
import { Review } from "@/data/types";
import CoordinateParser from "@/utils/geo/coordinate-parser";
import { guardedNavigate } from "@/utils/navigation";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useBackToTop } from "@/hooks/useBackToTop";
import BackToTopButton from "@/components/layout/back-to-top-button";
import { type ComponentRef, startTransition, useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useTheme } from "react-native-paper";
import ScreenHeader from "@/components/layout/screen-header";
import ErrorView from "@/components/status/error-view";
import LoadingIndicator from "@/components/status/loading-indicator";
import MapSkeleton from "../skeletons/map-skeleton";
import TrailObstacleWarning from "./obstacle/trail-obstacle-warning";
import TrailObstacleModal from "./obstacle/trail-obstacles-modal";
import TrailMiscInfo from "./trail-misc-section/trail-misc-accordion";

// keep-comment: rendered in four tab stacks; each passes its own follow and guide routes so back returns here, not to the first tab
export type FollowRoute =
  | "/(tabs)/(map)/follow/[identifier]"
  | "/(tabs)/trails/follow/[identifier]"
  | "/(tabs)/(profile-stack)/follow/[identifier]"
  | "/(tabs)/(home)/follow/[identifier]"
  | "/(tabs)/events/follow/[identifier]";

export type GuideRoute =
  | "/(tabs)/(map)/guide"
  | "/(tabs)/trails/guide"
  | "/(tabs)/(profile-stack)/guide"
  | "/(tabs)/(home)/guide"
  | "/(tabs)/events/guide";

interface Props {
  followRoute: FollowRoute;
  guideRoute: GuideRoute;
}

export default function TrailDetailsScreen({ followRoute, guideRoute }: Props) {
  const theme = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const { identifier } = useLocalSearchParams<{ identifier: string }>();
  const normalizedIdentifier: string = Array.isArray(identifier) ? identifier[0] : identifier;
  const {
    ref: scrollViewRef,
    visible: showBackToTop,
    onScroll,
    scrollToTop,
  } = useBackToTop<ComponentRef<typeof ScrollView>>();
  const surfaceToScrollToRef = useRef<ComponentRef<typeof View>>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [reviewCount, setReviewCount] = useState(0);
  const [showObstacleModal, setShowObstacleModal] = useState(false);
  const [transitionComplete, setTransitionComplete] = useState(false);

  useEffect(() => {
    startTransition(() => setTransitionComplete(true));
  }, []);

  const handleReviewsLoaded = useCallback((loadedReviews: Review[], total: number) => {
    setReviewCount(total);
    setReviews(loadedReviews);
  }, []);

  const {
    data: trail,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["trail", normalizedIdentifier],
    queryFn: () => getTrailByIdentifier(normalizedIdentifier),
    enabled: !!normalizedIdentifier && typeof normalizedIdentifier === "string",
    staleTime: TRAIL_DETAIL_STALE_TIME,
  });

  const { data: obstacles } = useTrailObstacles(normalizedIdentifier);
  // keep-comment: the last obstacle deleted or voted away leaves an empty list; it closes with the banner,
  // keep-comment: and stays closed when a later report brings the banner back
  if (showObstacleModal && obstacles?.length === 0) setShowObstacleModal(false);

  const { data: coords } = useTrailCoordinates(normalizedIdentifier, { staleTime: TRAIL_DETAIL_STALE_TIME });

  if (isLoading) {
    return <LoadingIndicator />;
  }

  // A failed refetch keeps the cached data, so the error screen is only for having nothing to show. keep-comment: refetch-error semantics
  if (isError && !trail) {
    return <ErrorView error={error} onRetry={refetch} />;
  }

  const images = trail?.trailImagesResponse ?? [];
  let coordinates: GeoJSON.Position[] = [];

  if (coords && trail) {
    coordinates = CoordinateParser({ data: coords.coordinates, identifier: trail.identifier });
  }

  const handleOpenFollowMap = () => {
    guardedNavigate(() => router.navigate({ pathname: followRoute, params: { identifier: normalizedIdentifier } }));
  };

  const onPressScrollToRatings = () => {
    surfaceToScrollToRef.current?.measure((_x, _y, _width, _height, _pageX, pageY) => {
      scrollViewRef.current?.scrollTo({ y: pageY, animated: true });
    });
  };

  return (
    <View style={[s.screen, { backgroundColor: theme.colors.background }]}>
      <ScrollView
        testID="trail-details-scroll"
        ref={scrollViewRef}
        contentContainerStyle={s.container}
        onScroll={onScroll}
        scrollEventThrottle={16}
      >
        <ScreenHeader
          testID="trail-details-header"
          title={trail?.name}
          subtitle={trail?.city.trim()}
          subtitleIcon="map-marker"
        />
        <View style={s.content}>
          <View style={s.imageContainer}>
            <ImageGallery images={images} />
          </View>
          {reviewCount > 0 && (
            <View style={s.ratingSection}>
              <Rating trailReviews={reviews} starColor={theme.colors.secondary} textStyle={s.ratingNumber} />
              <Pressable
                accessibilityRole="button"
                onPress={onPressScrollToRatings}
                style={({ pressed }) => pressed && { opacity: 0.7 }}
              >
                <Text style={[s.ratingNumber, { color: theme.colors.secondary }]}>
                  <Text style={s.text}>{t("trail.readReviews")}</Text>
                  {` (${reviewCount})`}
                </Text>
              </Pressable>
            </View>
          )}
          {trail?.contribution && (
            <TrailContributionBar trailIdentifier={trail.identifier} contribution={trail.contribution} />
          )}
          {trail && <TrailInfo trail={trail} />}
          {obstacles && obstacles.length > 0 && <TrailObstacleWarning onPress={() => setShowObstacleModal(true)} />}
          {trail && <UserBar trail={trail} />}
          {trail?.description && <TrailDescription trail={trail} />}
          {coords?.coordinates && coordinates.length > 0 && transitionComplete ? (
            <TrailMap trail={coordinates} onPress={handleOpenFollowMap} />
          ) : (
            <MapSkeleton text={t("trail.loadingMap")} />
          )}
          {trail && (
            <TrailMiscInfo trail={trail} onOpenGuide={() => guardedNavigate(() => router.navigate(guideRoute))} />
          )}

          {trail && (
            <TrailReviewsContainer
              trail={trail}
              surfaceToScrollToRef={surfaceToScrollToRef}
              onReviewsLoaded={handleReviewsLoaded}
            />
          )}
          <TrailObstacleModal
            visible={showObstacleModal}
            onDismiss={() => setShowObstacleModal(false)}
            obstacles={obstacles}
            trailIdentifier={normalizedIdentifier}
          />
        </View>
      </ScrollView>
      <BackToTopButton visible={showBackToTop} onPress={scrollToTop} />
    </View>
  );
}

const s = StyleSheet.create({
  screen: {
    flex: 1,
  },
  container: {
    paddingTop: 4,
    paddingBottom: 20,
    gap: 4,
  },
  content: {
    paddingHorizontal: 12,
    gap: 15,
  },
  text: {
    textDecorationLine: "underline",
    fontSize: 15,
  },
  ratingNumber: {
    fontSize: 15,
  },
  ratingSection: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  imageContainer: {
    alignItems: "center",
    justifyContent: "center",
  },
});

// TODO https://reactnative.dev/docs/the-new-architecture/layout-measurements
// TODO https://stackoverflow.com/questions/67250477/how-to-scroll-to-a-particular-view-inside-react-native-scrollview-hierarchy
// TODO https://stackoverflow.com/questions/31883211/scroll-to-top-of-scrollview
