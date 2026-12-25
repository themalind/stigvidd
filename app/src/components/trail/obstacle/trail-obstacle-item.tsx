// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { stigviddUserAtom } from "@/atoms/user-atoms";
import AlertDialog from "@/components/dialog/alert-dialog";
import InfoHeading from "@/components/layout/info-heading";
import AccountBannedDialog from "@/components/auth/account-banned-dialog";
import NotAuthenticatedDialog from "@/components/auth/not-authenticated-msg-dialog";
import ImageStrip from "@/components/media/image-strip";
import ReportContentForm from "@/components/report/report-content-form";
import { BORDER_RADIUS } from "@/constants/constants";
import { queryKeys } from "@/constants/query-keys";
import { TrailObstacle } from "@/data/types";
import { useCanWrite } from "@/hooks/auth/useCanWrite";
import { useObstacleMutations } from "@/hooks/trail/useObstacleMutations";
import { formatDate } from "@/utils/format/format-date";
import issueTypeParser from "@/components/trail/issue-type-parser";
import { MaterialCommunityIcons, MaterialIcons } from "@expo/vector-icons";
import { useAtomValue } from "jotai";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Divider, Text, useTheme } from "react-native-paper";
import { useTranslation } from "react-i18next";
import TrailObstacleUpdateForm from "./trail-obstacle-update-form";
import { useAuth } from "@/components/auth/auth-provider";

interface Props {
  obstacle: TrailObstacle;
  trailIdentifier: string;
  onCloseModal?: () => void;
  // keep-comment: off where a surrounding card already draws the edge
  outlined?: boolean;
  // keep-comment: off where the vote count is already explained above the item, as in the obstacle list
  explainVotes?: boolean;
}

type ObstacleDialog = "signIn" | "banned" | "vote" | "undoVote" | "edit" | "delete" | "report";

export default function TrailObstacleItem({
  obstacle,
  trailIdentifier,
  onCloseModal,
  outlined = true,
  explainVotes = true,
}: Props) {
  const theme = useTheme();
  const { isAuthenticated } = useAuth();
  const { t } = useTranslation();
  const { data: stigviddUser } = useAtomValue(stigviddUserAtom);
  const [dialog, setDialog] = useState<ObstacleDialog | null>(null);
  const closeDialog = () => setDialog(null);
  // keep-comment: for a late server reply, when the user may have opened another dialog
  const closeIfOpen = (name: ObstacleDialog) => setDialog((open) => (open === name ? null : open));
  const { reason } = useCanWrite();
  const hasVoted = obstacle.solvedVotes?.some((v) => v.userIdentifier === stigviddUser?.identifier);
  const isOwner = !!obstacle.userIdentifier && stigviddUser?.identifier === obstacle.userIdentifier;
  const labelStyle = [s.label, { color: theme.colors.onSurfaceVariant }];
  // keep-comment: trailing newlines from the input would render as blank lines
  const description = obstacle.description.trim();
  const images = obstacle.images ?? [];

  const { voteMutation, undoVoteMutation, deleteMutation } = useObstacleMutations(trailIdentifier);

  const openSignedIn = (name: ObstacleDialog) => setDialog(isAuthenticated ? name : "signIn");
  const openUnlessBanned = (name: ObstacleDialog) => openSignedIn(reason === "banned" ? "banned" : name);
  const openReport = () => openSignedIn("report");

  const confirm = (mutation: typeof voteMutation) => () => {
    mutation.mutate(obstacle.identifier);
    closeDialog();
  };

  return (
    <View
      testID="obstacle-card"
      style={[s.container, outlined && [s.outlined, { borderColor: theme.colors.outlineVariant }]]}
    >
      <View style={s.content}>
        <View testID="obstacle-header" style={s.categoryRow}>
          <View style={s.field}>
            <Text style={labelStyle}>{t("obstacle.category")}</Text>
            <Text style={[s.value, { color: theme.colors.onSurface }]}>{issueTypeParser(obstacle.issueType)}</Text>
          </View>
          {isOwner ? (
            <View style={s.ownerActions}>
              <Pressable
                testID="edit-obstacle-button"
                hitSlop={12}
                onPress={() => openUnlessBanned("edit")}
                disabled={deleteMutation.isPending}
                accessibilityRole="button"
                accessibilityLabel={t("obstacle.editTitle")}
              >
                <MaterialIcons size={20} name="edit" color={theme.colors.onSurfaceVariant} />
              </Pressable>
              <Pressable
                testID="delete-obstacle-button"
                hitSlop={12}
                onPress={() => setDialog("delete")}
                disabled={deleteMutation.isPending}
                accessibilityRole="button"
                accessibilityLabel={t("obstacle.deleteTitle")}
              >
                <MaterialIcons size={20} name="delete-outline" color={theme.colors.onSurface} />
              </Pressable>
            </View>
          ) : (
            <Pressable
              testID="report-obstacle-button"
              hitSlop={12}
              onPress={openReport}
              accessibilityRole="button"
              accessibilityLabel={t("obstacle.reportTitle")}
            >
              <MaterialCommunityIcons size={20} name="alert-circle" color={theme.colors.outline} />
            </Pressable>
          )}
        </View>
        <Divider />
        {(description || images.length === 0) && (
          <View style={s.field}>
            <Text style={labelStyle}>{t("obstacle.description")}</Text>
            <Text style={[s.description, { color: theme.colors.onSurface }]}>
              {description || t("obstacle.removedDescription")}
            </Text>
          </View>
        )}
        <ImageStrip images={images} variant="plain" onReport={isOwner ? undefined : openReport} />
        <View style={s.footer}>
          <View style={s.field}>
            <Text style={labelStyle}>{t("obstacle.date")}</Text>
            <Text style={[s.value, { color: theme.colors.onSurface }]}>{formatDate(obstacle.createdAt)}</Text>
          </View>

          <View testID="obstacle-solved" style={[s.field, s.solvedField]}>
            {explainVotes ? (
              <InfoHeading
                label={t("obstacle.gone")}
                labelStyle={labelStyle}
                infoTitle={t("obstacle.goneInfoTitle")}
                infoHitSlop={INFO_HIT_SLOP}
                // keep-comment: the same text as the box above the obstacle list, so the two never drift apart
                infoIntro={t("obstacle.modalBody")}
              />
            ) : (
              <Text style={labelStyle}>{t("obstacle.gone")}</Text>
            )}
            <View style={s.voteGroup}>
              <Text style={s.voteCount}>{obstacle.solvedVoteCount ?? obstacle.solvedVotes?.length ?? 0}/3</Text>
              {!isOwner && (
                <Pressable
                  testID="vote-button"
                  accessibilityRole="button"
                  accessibilityLabel={hasVoted ? t("obstacle.undoTitle") : t("obstacle.markFixed")}
                  hitSlop={12}
                  onPress={() => (hasVoted ? openSignedIn("undoVote") : openUnlessBanned("vote"))}
                  disabled={voteMutation.isPending || undoVoteMutation.isPending}
                >
                  <MaterialIcons
                    size={24}
                    name={hasVoted ? "check-circle" : "radio-button-unchecked"}
                    color={voteMutation.isPending ? theme.colors.outline : theme.colors.tertiary}
                  />
                </Pressable>
              )}
            </View>
          </View>
        </View>
      </View>
      <TrailObstacleUpdateForm
        visible={dialog === "edit"}
        onDismiss={() => closeIfOpen("edit")}
        obstacleIdentifier={obstacle.identifier}
        trailIdentifier={trailIdentifier}
        initialDescription={obstacle.description}
        initialIssueType={obstacle.issueType}
        initialImages={images}
      />
      <AlertDialog
        visible={dialog === "delete"}
        onDismiss={closeDialog}
        title={t("obstacle.deleteTitle")}
        infoText={[t("obstacle.deleteConfirm")]}
        icon="delete-outline"
        tone="danger"
        irreversible
        onConfirm={confirm(deleteMutation)}
        confirmText={t("common.delete")}
        cancelText={t("common.cancel")}
      />
      <ReportContentForm
        visible={dialog === "report"}
        contentType="TrailObstacle"
        contentIdentifier={obstacle.identifier}
        invalidateQueryKey={queryKeys.obstacles.ofTrail(trailIdentifier)}
        onDismiss={() => closeIfOpen("report")}
      />
      <AccountBannedDialog visible={dialog === "banned"} onDismiss={closeDialog} />
      <NotAuthenticatedDialog
        visible={dialog === "signIn"}
        onDissmiss={closeDialog}
        onBeforeNavigate={onCloseModal}
        infoMessage={t("obstacle.notAuthVote")}
      />
      <AlertDialog
        visible={dialog === "vote"}
        onDismiss={closeDialog}
        title={t("obstacle.fixedTitle")}
        infoText={[t("obstacle.fixedConfirm"), t("obstacle.fixedInfo")]}
        icon="check-circle-outline"
        onConfirm={confirm(voteMutation)}
        confirmText={t("common.ok")}
        cancelText={t("common.cancel")}
      />
      <AlertDialog
        visible={dialog === "undoVote"}
        onDismiss={closeDialog}
        title={t("obstacle.undoTitle")}
        infoText={[t("obstacle.undoInfo1"), t("obstacle.undoInfo2"), t("obstacle.undoInfo3")]}
        icon="undo-variant"
        tone="danger"
        onConfirm={confirm(undoVoteMutation)}
        confirmText={t("common.delete")}
        cancelText={t("common.cancel")}
      />
    </View>
  );
}

// keep-comment: no reach downwards, so a tap just above the vote circle votes instead of opening the info
const INFO_HIT_SLOP = { top: 16, left: 16, right: 16, bottom: 0 };

const s = StyleSheet.create({
  container: {
    padding: 12,
  },
  outlined: {
    borderWidth: 1,
    borderRadius: BORDER_RADIUS,
  },
  content: {
    gap: 10,
  },
  field: {
    gap: 2,
  },
  categoryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  ownerActions: {
    flexDirection: "row",
    gap: 16,
  },
  label: {
    fontSize: 11,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  value: {
    fontSize: 14,
    fontWeight: "600",
  },
  description: {
    fontSize: 14,
    lineHeight: 20,
  },
  footer: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
  },
  solvedField: {
    alignItems: "flex-end",
    // keep-comment: room between the info button and the vote circle stacked under it, see INFO_HIT_SLOP
    gap: 8,
  },
  voteGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  voteCount: {
    opacity: 0.6,
    fontSize: 12,
  },
});
