// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import AlertDialog from "@/components/dialog/alert-dialog";
import NotAuthenticatedDialog from "@/components/auth/not-authenticated-msg-dialog";
import ReportContentForm from "@/components/report/report-content-form";
import { useAuth } from "@/components/auth/auth-provider";
import ImageStrip from "@/components/media/image-strip";
import { stigviddUserAtom } from "@/atoms/user-atoms";
import { BORDER_RADIUS } from "@/constants/constants";
import { queryKeys } from "@/constants/query-keys";
import { Review } from "@/data/types";
import { useDeleteReview } from "@/hooks/review/useDeleteReview";
import { formatDate } from "@/utils/format/format-date";
import { useAtom } from "jotai";
import { Fragment, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Divider, List, Text, useTheme } from "react-native-paper";
import { useTranslation } from "react-i18next";
import { Rating } from "./rating";

interface ReviewProps {
  reviews: Review[];
  // keep-comment: takes no review, since the editor fetches the user's own one fresh
  onEditOwn?: () => void;
}

export default function ReviewSection({ reviews, onEditOwn }: ReviewProps) {
  const theme = useTheme();
  const { t } = useTranslation();
  const { isAuthenticated } = useAuth();
  const [{ data: user }] = useAtom(stigviddUserAtom);
  const [showAuthDialog, setShowAuthDialog] = useState(false);
  const [reportedReview, setReportedReview] = useState<Review | null>(null);
  const [reviewToDelete, setReviewToDelete] = useState<{ reviewIdentifier: string; trailIdentifier: string } | null>(
    null,
  );
  const deleteMutation = useDeleteReview();

  const handleDelete = (reviewIdentifier: string, trailIdentifier: string) => {
    setReviewToDelete({ reviewIdentifier, trailIdentifier });
  };

  const handleReportReview = (review: Review) => {
    if (!isAuthenticated) {
      setShowAuthDialog(true);
      return;
    }

    setReportedReview(review);
  };

  return (
    <List.Section style={s.listSection}>
      {reviews.map((review) => (
        <Fragment key={review.identifier}>
          <List.Accordion
            style={{
              backgroundColor: theme.colors.surface,
            }}
            contentStyle={{ paddingLeft: 0 }}
            titleStyle={[s.title, { backgroundColor: theme.colors.surface, color: theme.colors.onSurface }]}
            right={(props) => (
              <List.Icon
                style={{
                  transform: [{ translateY: -10 }, { translateX: 15 }],
                  alignItems: "center",
                }}
                {...props}
                icon={props.isExpanded ? "chevron-up" : "chevron-down"}
              />
            )}
            title={review.userName ?? t("review.deletedUser")}
            description={
              <View
                style={{
                  transform: [{ translateX: -5 }],
                }}
              >
                <Rating review={review} variant="stars" starColor={theme.colors.secondary} />
              </View>
            }
          >
            <View style={[s.reviewTextContainer, { backgroundColor: theme.colors.surface }]}>
              <View style={{ gap: 20 }}>{review.trailReview && <Text>{review.trailReview}</Text>}</View>
              {review.reviewImages && <ImageStrip images={review.reviewImages} variant="plain" />}
            </View>
            <View style={[s.bottomContainer, { backgroundColor: theme.colors.surface }]}>
              <Text>
                {review.editedAt
                  ? `${formatDate(review.createdAt)} · ${t("review.edited")}`
                  : formatDate(review.createdAt)}
              </Text>
              <View style={s.actionContainer}>
                {!!onEditOwn && !!review.userIdentifier && user?.identifier === review.userIdentifier && (
                  <Pressable
                    testID="edit-review-button"
                    accessibilityRole="button"
                    accessibilityLabel={t("review.edit")}
                    onPress={onEditOwn}
                  >
                    <List.Icon color={theme.colors.outline} icon="pencil-outline" />
                  </Pressable>
                )}
                {!!review.userIdentifier && user?.identifier !== review.userIdentifier && (
                  <Pressable
                    testID="report-review-button"
                    accessibilityRole="button"
                    accessibilityLabel={t("report.reviewAction")}
                    onPress={() => handleReportReview(review)}
                  >
                    <List.Icon color={theme.colors.outline} icon="alert-circle" />
                  </Pressable>
                )}
                {!!review.userIdentifier && user?.identifier === review.userIdentifier && (
                  <Pressable
                    testID="delete-review-button"
                    accessibilityRole="button"
                    accessibilityLabel={t("review.deleteTitle")}
                    disabled={deleteMutation.isPending}
                    onPress={() => handleDelete(review.identifier, review.trailIdentifier)}
                  >
                    <List.Icon
                      color={deleteMutation.isPending ? theme.colors.surfaceDisabled : theme.colors.outline}
                      icon="trash-can-outline"
                    />
                  </Pressable>
                )}
              </View>
            </View>
          </List.Accordion>
          <Divider />
        </Fragment>
      ))}
      {reportedReview && (
        <ReportContentForm
          visible
          contentType="Review"
          contentIdentifier={reportedReview.identifier}
          invalidateQueryKey={queryKeys.reviews.ofTrail(reportedReview.trailIdentifier)}
          onDismiss={() => setReportedReview(null)}
        />
      )}
      <NotAuthenticatedDialog
        visible={showAuthDialog}
        onDissmiss={() => setShowAuthDialog(false)}
        infoMessage={t("report.notAuthReport")}
      />
      <AlertDialog
        testID="review-delete-dialog"
        visible={reviewToDelete !== null}
        onDismiss={() => setReviewToDelete(null)}
        title={t("review.deleteTitle")}
        infoText={[t("review.deleteConfirm")]}
        icon="delete-outline"
        tone="danger"
        irreversible
        confirmText={t("common.delete")}
        cancelText={t("common.cancel")}
        onConfirm={() => {
          if (reviewToDelete) deleteMutation.mutate(reviewToDelete);
          setReviewToDelete(null);
        }}
      />
    </List.Section>
  );
}

const s = StyleSheet.create({
  listSection: {
    borderRadius: BORDER_RADIUS,
  },
  title: {
    fontWeight: 700,
    fontSize: 14,
    paddingBottom: 10,
    alignItems: "center",
  },
  reviewTextContainer: {
    alignItems: "flex-start",
  },
  actionContainer: {
    flexDirection: "row",
    gap: 40,
  },
  bottomContainer: {
    alignItems: "flex-end",
    justifyContent: "space-between",
    flexDirection: "row",
    paddingBottom: 10,
    paddingTop: 15,
    paddingRight: 10,
  },
});
