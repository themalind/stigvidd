// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import AppButton from "@/components/display/app-button";
import { ApiError } from "@/api/core/api-error";
import { stigviddUserAtom } from "@/atoms/user-atoms";
import AlertDialog from "@/components/dialog/alert-dialog";
import AccountBannedDialog from "@/components/auth/account-banned-dialog";
import { useAuth } from "@/components/auth/auth-provider";
import HikeDetailLayout, { HikeDetailFallback } from "@/components/hike/hike-detail-layout";
import ImageStrip from "@/components/media/image-strip";
import LoadingIndicator from "@/components/status/loading-indicator";
import ReportContentForm from "@/components/report/report-content-form";
import ReshareHikeModal from "@/components/shared-hike/reshare-hike-modal";
import TrailWalkCard from "@/components/trail/walk/trail-walk-card";
import { queryKeys } from "@/constants/query-keys";
import { SharedHike } from "@/data/types";
import { useSharedHikeMutations } from "@/hooks/shared-hikes/useSharedHikeMutations";
import { useSharedHikes } from "@/hooks/shared-hikes/useSharedHikes";
import { useShareMutations } from "@/hooks/shared-hikes/useShareMutations";
import { useCanWrite } from "@/hooks/auth/useCanWrite";
import { formatDate } from "@/utils/format/format-date";
import { guardedNavigate } from "@/utils/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useAtomValue } from "jotai";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { Text, useTheme } from "react-native-paper";

type SharedHikeDialog = { name: "delete" | "share" | "banned" } | { name: "reportImage"; imageIdentifier: string };

export default function SharedHikeDetailsScreen() {
  const theme = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { isAuthenticated } = useAuth();
  const user = useAtomValue(stigviddUserAtom);
  const { reason } = useCanWrite();
  const [dialog, setDialog] = useState<SharedHikeDialog | null>(null);
  const closeDialog = () => setDialog(null);
  // keep-comment: for a late server reply, when the user may have opened another dialog
  const closeIfOpen = (name: SharedHikeDialog["name"]) => setDialog((open) => (open?.name === name ? null : open));
  const [removedHike, setRemovedHike] = useState<SharedHike | null>(null);

  const { identifier } = useLocalSearchParams<{ identifier: string }>();
  const hikeIdentifier: string = Array.isArray(identifier) ? identifier[0] : identifier;

  const {
    data: found,
    isPending,
    isError,
    error,
    refetch,
  } = useSharedHikes(
    useCallback((hikes: SharedHike[]) => hikes.find((h) => h.hikeIdentifier === hikeIdentifier), [hikeIdentifier]),
  );
  // keep-comment: the list drops a removed hike before the pop animation ends, so keep drawing it until then
  const sharedHike = found ?? removedHike;

  const { removeMutation } = useSharedHikeMutations();
  const { reshareMutation } = useShareMutations();

  if (!sharedHike) {
    if (!isAuthenticated) return <HikeDetailFallback error={new ApiError("Not signed in", 401)} />;
    if (isError) return <HikeDetailFallback error={error} onRetry={refetch} />;
    if (isPending) return <LoadingIndicator />;
    return <HikeDetailFallback error={new ApiError("Shared hike not found", 404)} />;
  }

  const openFollowMap = () => {
    // keep-comment: the follow screen reads the route from this key, so it paints without a second request
    queryClient.setQueryData(queryKeys.hikes.route(sharedHike.hikeIdentifier), sharedHike.coordinates);
    guardedNavigate(() =>
      router.navigate({
        pathname: "/(tabs)/(profile-stack)/hike-follow/[identifier]",
        params: { identifier: sharedHike.hikeIdentifier, name: sharedHike.hikeName, shared: "1" },
      }),
    );
  };

  const handleRemove = () => {
    // keep-comment: closed at once, since a second confirm would replace the first one's onSuccess
    closeDialog();
    removeMutation.mutate(sharedHike.hikeIdentifier, {
      onSuccess: () => {
        setRemovedHike(sharedHike);
        router.back();
      },
    });
  };

  return (
    <HikeDetailLayout
      title={sharedHike.hikeName}
      idPrefix="shared-hike"
      hikeIdentifier={sharedHike.hikeIdentifier}
      coordinates={sharedHike.coordinates}
      onOpenMap={openFollowMap}
      hikeLength={sharedHike.hikeLength}
      duration={sharedHike.duration}
      facts={[
        { label: t("hike.sharedByTitle"), value: sharedHike.sharedByName ?? t("hike.deletedUser") },
        { label: t("hike.sharedOn"), value: formatDate(sharedHike.sharedAt) },
      ]}
      info={sharedHike}
      beforeMap={
        <TrailWalkCard
          trail={{ identifier: sharedHike.hikeIdentifier, name: sharedHike.hikeName, isSharedHike: true }}
          stack="profile"
        />
      }
      media={
        <ImageStrip
          title={t("hike.images")}
          images={sharedHike.images}
          onReport={(image) =>
            setDialog(
              reason === "banned" ? { name: "banned" } : { name: "reportImage", imageIdentifier: image.identifier },
            )
          }
        />
      }
      actions={
        <View style={s.actionColumn}>
          {!sharedHike.allowResharing && (
            <Text variant="bodySmall" style={[s.resharingNote, { color: theme.colors.onSurfaceVariant }]}>
              {t("hike.resharingDisabledNote")}
            </Text>
          )}
          {sharedHike.allowResharing && (
            <AppButton
              slim
              testID="shared-hike-share"
              mode="contained"
              icon="share"
              onPress={() => setDialog({ name: reason === "banned" ? "banned" : "share" })}
            >
              {t("hike.reshare")}
            </AppButton>
          )}
          <AppButton
            slim
            testID="shared-hike-delete"
            style={s.removeButton}
            mode="text"
            icon="delete-outline"
            textColor={theme.colors.error}
            disabled={removeMutation.isPending}
            onPress={() => setDialog({ name: "delete" })}
          >
            {t("hike.removeShared")}
          </AppButton>
        </View>
      }
    >
      <AlertDialog
        visible={dialog?.name === "delete"}
        onDismiss={closeDialog}
        title={t("hike.deleteTitle")}
        infoText={[t("hike.removeSharedConfirm")]}
        warning={t("hike.removeSharedNote")}
        icon="delete-outline"
        tone="danger"
        confirmText={t("common.delete")}
        cancelText={t("common.cancel")}
        onConfirm={handleRemove}
      />
      <AccountBannedDialog visible={dialog?.name === "banned"} onDismiss={closeDialog} />
      {dialog?.name === "reportImage" && (
        <ReportContentForm
          visible
          contentType="HikeImage"
          contentIdentifier={dialog.imageIdentifier}
          invalidateQueryKey={queryKeys.sharedHikes.list(user.data?.identifier)}
          onDismiss={() => closeIfOpen("reportImage")}
        />
      )}
      <ReshareHikeModal
        visible={dialog?.name === "share"}
        onDismiss={closeDialog}
        onShare={(friendNickNames) =>
          reshareMutation.mutate(
            { hikeIdentifier: sharedHike.hikeIdentifier, reShareToNames: friendNickNames },
            { onSettled: () => closeIfOpen("share") },
          )
        }
        isPending={reshareMutation.isPending}
        excludeNickNames={[sharedHike.sharedByName, sharedHike.createdByName].filter((n): n is string => !!n)}
      />
    </HikeDetailLayout>
  );
}

const s = StyleSheet.create({
  actionColumn: {
    flex: 1,
    gap: 6,
  },
  removeButton: {
    alignSelf: "center",
  },
  resharingNote: {
    textAlign: "center",
  },
});
