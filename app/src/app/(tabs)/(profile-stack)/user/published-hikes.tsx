// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { withdrawHikeSubmission } from "@/api/hike-submissions";
import { showErrorAtom, showSuccessAtom } from "@/atoms/snackbar-atoms";
import AlertDialog from "@/components/dialog/alert-dialog";
import ScreenHeader from "@/components/layout/screen-header";
import EmptyStateCard from "@/components/status/empty-state-card";
import ErrorView from "@/components/status/error-view";
import LikeCount from "@/components/display/like-count";
import RouteThumbnail from "@/components/hike/route-thumbnail";
import LoadingIndicator from "@/components/status/loading-indicator";
import { BORDER_RADIUS, SCREEN_PADDING } from "@/constants/constants";
import { Hike, HikeSubmission, HikeSubmissionStatus } from "@/data/types";
import { useMyHikes } from "@/hooks/hike/useMyHikes";
import { HIKE_SUBMISSIONS_QUERY_ROOT, useMyHikeSubmissions } from "@/hooks/hike/useMyHikeSubmissions";
import { formatDate } from "@/utils/format/format-date";
import { formatDistanceKm } from "@/utils/format/format-distance";
import { guardedNavigate } from "@/utils/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useSetAtom } from "jotai";
import { useState } from "react";
import BackToTopButton from "@/components/layout/back-to-top-button";
import { useBackToTop } from "@/hooks/useBackToTop";
import { useTranslation } from "react-i18next";
import { FlatList, Pressable, StyleSheet, View } from "react-native";
import { Icon, IconButton, MD3Theme, Text, useTheme } from "react-native-paper";

const THUMBNAIL_SIZE = 64;

function statusColors(status: HikeSubmissionStatus, theme: MD3Theme) {
  switch (status) {
    case "Approved":
      return { background: theme.colors.primaryContainer, text: theme.colors.onPrimaryContainer };
    case "Rejected":
      return { background: theme.colors.errorContainer, text: theme.colors.onErrorContainer };
    default:
      return { background: theme.colors.tertiaryContainer, text: theme.colors.onTertiaryContainer };
  }
}

const routesByHike = (hikes: Hike[]) =>
  new Map(hikes.flatMap((h) => (h.coordinates ? [[h.identifier, h.coordinates] as const] : [])));

interface RowProps {
  submission: HikeSubmission;
  coordinates?: string;
  onWithdraw: (submission: HikeSubmission) => void;
}

function SubmissionRow({ submission, coordinates, onWithdraw }: RowProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const colors = statusColors(submission.status, theme);
  const published = submission.status === "Approved" && submission.publishedTrailIdentifier;
  const date =
    submission.status === "Approved" && submission.decidedAt
      ? t("publish.publishedOn", { date: formatDate(submission.decidedAt) })
      : t("publish.submittedOn", { date: formatDate(submission.createdAt) });

  const openTrail = () => {
    if (!submission.publishedTrailIdentifier) return;
    const identifier = submission.publishedTrailIdentifier;
    guardedNavigate(() =>
      router.navigate({ pathname: "/(tabs)/(profile-stack)/trail/[identifier]", params: { identifier } }),
    );
  };

  return (
    <Pressable
      testID={`submission-${submission.identifier}`}
      accessibilityRole="button"
      disabled={!published}
      onPress={openTrail}
      style={[s.card, { backgroundColor: theme.colors.surface }]}
    >
      <View style={s.row}>
        {submission.imageUrl ? (
          <Image source={{ uri: submission.imageUrl }} style={s.thumbnail} contentFit="cover" />
        ) : (
          <View testID={`submission-route-${submission.identifier}`}>
            <RouteThumbnail coordinates={coordinates} identifier={submission.identifier} size={THUMBNAIL_SIZE} />
          </View>
        )}
        <View style={s.flex}>
          <Text style={s.name} numberOfLines={1}>
            {submission.name}
          </Text>
          <View style={s.statusRow}>
            <Text style={[s.status, { backgroundColor: colors.background, color: colors.text }]}>
              {t(`publish.status.${submission.status}`)}
            </Text>
            {submission.status === "Approved" && <LikeCount count={submission.likeCount} />}
          </View>
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
            {`${formatDistanceKm(submission.trailLength)} · ${date}`}
          </Text>
        </View>
        {published && <Icon source="chevron-right" size={20} />}
        {submission.status !== "Approved" && (
          <IconButton
            testID={`submission-withdraw-${submission.identifier}`}
            icon="undo-variant"
            iconColor={theme.colors.onSurfaceVariant}
            accessibilityLabel={t("publish.withdraw")}
            onPress={() => onWithdraw(submission)}
          />
        )}
      </View>
      {submission.status === "Rejected" && submission.rejectionReason && (
        <Text style={[s.reason, { backgroundColor: theme.colors.background }]}>
          <Text style={s.bold}>{`${t("publish.fromStigvidd")} `}</Text>
          {submission.rejectionReason}
        </Text>
      )}
    </Pressable>
  );
}

export default function PublishedHikesScreen() {
  const theme = useTheme();
  const { ref: listRef, visible: showBackToTop, onScroll, scrollToTop } = useBackToTop<FlatList<HikeSubmission>>();
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const setErrorMsg = useSetAtom(showErrorAtom);
  const setSuccessMsg = useSetAtom(showSuccessAtom);
  const [toWithdraw, setToWithdraw] = useState<HikeSubmission | null>(null);
  const { data, isLoading, isError, error, refetch } = useMyHikeSubmissions();
  const { data: routes } = useMyHikes(routesByHike);

  const withdraw = useMutation({
    mutationFn: (submission: HikeSubmission) => withdrawHikeSubmission(submission.identifier),
    onSuccess: () => {
      setSuccessMsg(t("publish.withdrawn"));
      void queryClient.invalidateQueries({ queryKey: [HIKE_SUBMISSIONS_QUERY_ROOT] });
    },
    onError: () => setErrorMsg(t("hike.genericError")),
    onSettled: () => setToWithdraw(null),
  });

  if (isLoading) return <LoadingIndicator />;

  // keep-comment: a failed refetch keeps the cached data, so the error screen is only for having nothing to show
  if (isError && !data) return <ErrorView error={error} onRetry={refetch} />;

  return (
    <View style={[s.screen, { backgroundColor: theme.colors.background }]}>
      <ScreenHeader
        title={t("profile.myPublishedHikes")}
        icon={<Icon source="upload" size={24} color={theme.colors.tertiary} />}
      />
      <FlatList
        ref={listRef}
        onScroll={onScroll}
        scrollEventThrottle={16}
        data={data ?? []}
        keyExtractor={(item) => item.identifier}
        contentContainerStyle={s.list}
        renderItem={({ item }) => (
          <SubmissionRow
            submission={item}
            coordinates={item.sourceHikeIdentifier ? routes?.get(item.sourceHikeIdentifier) : undefined}
            onWithdraw={setToWithdraw}
          />
        )}
        ListEmptyComponent={
          <EmptyStateCard
            icon="upload"
            titleKey="emptyState.published.title"
            bodyKey="emptyState.published.body"
            stepKeys={["emptyState.published.open", "emptyState.published.publish", "emptyState.published.review"]}
            action={{
              labelKey: "profile.myHikes",
              onPress: () => guardedNavigate(() => router.navigate("/(tabs)/(profile-stack)/user/my-hikes")),
            }}
          />
        }
      />
      <BackToTopButton visible={showBackToTop} onPress={scrollToTop} />
      <AlertDialog
        visible={toWithdraw !== null}
        onDismiss={() => setToWithdraw(null)}
        title={t("publish.withdrawTitle")}
        infoText={[t("publish.withdrawConfirm")]}
        icon="undo-variant"
        tone="danger"
        confirmText={t("publish.withdraw")}
        cancelText={t("common.cancel")}
        onConfirm={() => toWithdraw && withdraw.mutate(toWithdraw)}
      />
    </View>
  );
}

const s = StyleSheet.create({
  screen: {
    flex: 1,
  },
  list: {
    paddingTop: 8,
    paddingHorizontal: SCREEN_PADDING,
    paddingBottom: 30,
    gap: 10,
  },
  card: {
    padding: 10,
    gap: 8,
    borderRadius: BORDER_RADIUS,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  thumbnail: {
    width: THUMBNAIL_SIZE,
    height: THUMBNAIL_SIZE,
    borderRadius: BORDER_RADIUS,
  },
  flex: {
    flex: 1,
    gap: 4,
  },
  name: {
    fontFamily: "Inter_600SemiBold",
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  status: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: BORDER_RADIUS,
    overflow: "hidden",
  },
  reason: {
    padding: 10,
    borderRadius: BORDER_RADIUS,
    overflow: "hidden",
  },
  bold: {
    fontFamily: "Inter_600SemiBold",
  },
});
