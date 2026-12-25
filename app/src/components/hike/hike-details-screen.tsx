// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { ApiError } from "@/api/core/api-error";
import { showErrorAtom } from "@/atoms/snackbar-atoms";
import { stigviddUserAtom } from "@/atoms/user-atoms";
import AlertDialog from "@/components/dialog/alert-dialog";
import AccountBannedDialog from "@/components/auth/account-banned-dialog";
import { useAuth } from "@/components/auth/auth-provider";
import HikeDetailLayout, { HikeDetailFallback } from "@/components/hike/hike-detail-layout";
import ImageStrip from "@/components/media/image-strip";
import LoadingIndicator from "@/components/status/loading-indicator";
import SlimButton from "@/components/display/slim-button";
import ShareHikeModal, { ShareHikeFormFields } from "@/components/shared-hike/share-hike-modal";
import ShareRecipientsDialog from "@/components/shared-hike/share-recipients-dialog";
import ShareRecipientsRow from "@/components/shared-hike/share-recipients-row";
import EditHikeModal, { EditHikeFormFields } from "@/components/hike/edit-hike-modal";
import { BORDER_RADIUS, MAX_HIKE_IMAGES, MAX_PENDING_SUBMISSIONS } from "@/constants/constants";
import { queryKeys } from "@/constants/query-keys";
import PublishHikeCard from "@/components/hike/publish-hike-card";
import PublishHikeModal from "@/components/hike/publish-hike-modal";
import { Hike, HikeSubmission, OutgoingSharedHike } from "@/data/types";
import { useOutgoingShares } from "@/hooks/shared-hikes/useOutgoingShares";
import { useShareMutations } from "@/hooks/shared-hikes/useShareMutations";
import { recipientsOf } from "@/utils/share/outgoing-shares";
import { useHikeImageMutations } from "@/hooks/hike/useHikeImageMutations";
import { useHikeMutations } from "@/hooks/hike/useHikeMutations";
import { useMyHikeSubmissions } from "@/hooks/hike/useMyHikeSubmissions";
import { useMyHikes } from "@/hooks/hike/useMyHikes";
import { useCanWrite } from "@/hooks/auth/useCanWrite";
import { usePopToTopOnSignOut } from "@/hooks/auth/usePopToTopOnSignOut";
import { formatDate } from "@/utils/format/format-date";
import { guardedNavigate } from "@/utils/navigation";
import { pickImages } from "@/utils/image/pick-images";
import { useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useAtomValue, useSetAtom } from "jotai";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet } from "react-native";
import { Icon, useTheme } from "react-native-paper";

// keep-comment: each tab stack passes its own follow route, so back from the map returns to this screen
export type HikeFollowRoute =
  "/(tabs)/(home)/hike-follow/[identifier]" | "/(tabs)/(profile-stack)/hike-follow/[identifier]";

type HikeDialog =
  | { name: "delete" | "share" | "edit" | "publish" | "banned" | "recipients" }
  | { name: "deleteImage"; imageIdentifier: string };

export default function HikeDetailsScreen({ hikeFollowRoute }: { hikeFollowRoute: HikeFollowRoute }) {
  const theme = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { isAuthenticated } = useAuth();
  usePopToTopOnSignOut();
  const user = useAtomValue(stigviddUserAtom);
  const setErrorMsg = useSetAtom(showErrorAtom);
  const { reason } = useCanWrite();
  const { identifier, shareWith } = useLocalSearchParams<{ identifier: string; shareWith?: string }>();
  const shareWithName = Array.isArray(shareWith) ? shareWith[0] : shareWith;
  const [dialog, setDialog] = useState<HikeDialog | null>(() =>
    shareWithName ? { name: reason === "banned" ? "banned" : "share" } : null,
  );
  const closeDialog = () => setDialog(null);
  // keep-comment: for a late server reply, when the user may have opened another dialog
  const closeIfOpen = (name: HikeDialog["name"]) => setDialog((open) => (open?.name === name ? null : open));
  const [deletedHike, setDeletedHike] = useState<Hike | null>(null);

  const hikeIdentifier: string = Array.isArray(identifier) ? identifier[0] : identifier;
  const hikeImages = useHikeImageMutations(hikeIdentifier);
  const { data: hasPendingSubmission = false } = useMyHikeSubmissions(
    useCallback(
      (submissions: HikeSubmission[]) =>
        submissions.some((s) => s.sourceHikeIdentifier === hikeIdentifier && s.status === "Pending"),
      [hikeIdentifier],
    ),
  );
  const { data: published = null } = useMyHikeSubmissions(
    useCallback(
      (submissions: HikeSubmission[]) => {
        const approved = submissions.find(
          (s) => s.sourceHikeIdentifier === hikeIdentifier && s.status === "Approved" && s.publishedTrailIdentifier,
        );
        return approved ? { at: approved.decidedAt ?? null } : null;
      },
      [hikeIdentifier],
    ),
  );
  const { data: atPendingLimit = false } = useMyHikeSubmissions(
    useCallback(
      (submissions: HikeSubmission[]) =>
        submissions.filter((s) => s.status === "Pending").length >= MAX_PENDING_SUBMISSIONS,
      [],
    ),
  );
  const { data: hasSubmission = false } = useMyHikeSubmissions(
    useCallback(
      (submissions: HikeSubmission[]) =>
        submissions.some((s) => s.sourceHikeIdentifier === hikeIdentifier && s.status !== "Rejected"),
      [hikeIdentifier],
    ),
  );

  const { data: recipients = [] } = useOutgoingShares(
    useCallback((hikes: OutgoingSharedHike[]) => recipientsOf(hikes, hikeIdentifier), [hikeIdentifier]),
  );

  const {
    data: found,
    isPending,
    isError,
    error,
    refetch,
  } = useMyHikes(useCallback((hikes: Hike[]) => hikes.find((h) => h.identifier === hikeIdentifier), [hikeIdentifier]));
  // keep-comment: the list drops a deleted hike before the pop animation ends, so keep drawing it until then
  const hike = found ?? deletedHike;

  const { updateMutation, deleteMutation } = useHikeMutations();
  const { shareMutation } = useShareMutations();

  if (!hike) {
    if (!isAuthenticated) return <HikeDetailFallback error={new ApiError("Not signed in", 401)} />;
    if (isError) return <HikeDetailFallback error={error} onRetry={refetch} />;
    if (isPending) return <LoadingIndicator />;
    return <HikeDetailFallback error={new ApiError("Hike not found", 404)} />;
  }

  const unlessBanned = (open: () => void) => () => (reason === "banned" ? setDialog({ name: "banned" }) : open());

  const openFollowMap = () => {
    // keep-comment: the follow screen reads the route from this key, so it paints without a second request
    queryClient.setQueryData(queryKeys.hikes.route(hike.identifier), hike.coordinates ?? "");
    guardedNavigate(() =>
      router.navigate({ pathname: hikeFollowRoute, params: { identifier: hike.identifier, name: hike.name } }),
    );
  };

  const { images } = hike;

  const addImages = async () => {
    const limit = MAX_HIKE_IMAGES - images.length;
    if (limit <= 0) return;
    try {
      const uris = await pickImages({ limit });
      if (uris && uris.length > 0) hikeImages.upload(uris);
    } catch {
      setErrorMsg(t("hike.imageUploadError"));
    }
  };

  const handleDelete = () => {
    // keep-comment: closed at once, since a second confirm would replace the first one's onSuccess
    closeDialog();
    deleteMutation.mutate(hike.identifier, {
      onSuccess: () => {
        setDeletedHike(hike);
        router.back();
      },
    });
  };

  const handleEdit = (data: EditHikeFormFields) => {
    updateMutation.mutate(
      {
        hikeIdentifier: hike.identifier,
        name: data.name,
        gettingThere: data.gettingThere || null,
        parkingInfo: data.parkingInfo || null,
        description: data.description || null,
      },
      { onSuccess: () => closeIfOpen("edit") },
    );
  };

  const handleShare = async (friendNickNames: string[], formData: ShareHikeFormFields) => {
    try {
      await updateMutation.mutateAsync({
        hikeIdentifier: hike.identifier,
        parkingInfo: formData.parkingInfo || null,
        gettingThere: formData.gettingThere || null,
        description: formData.description || null,
      });
    } catch {
      return;
    }
    shareMutation.mutate(
      {
        hikeIdentifier: hike.identifier,
        sharedWithNames: friendNickNames,
        allowResharing: formData.allowResharing || false,
      },
      { onSettled: () => closeIfOpen("share") },
    );
  };

  return (
    <HikeDetailLayout
      title={hike.name}
      headerAction={
        <Pressable
          testID="hike-edit"
          hitSlop={12}
          onPress={unlessBanned(() => setDialog({ name: "edit" }))}
          accessibilityRole="button"
          accessibilityLabel={t("hike.edit")}
          style={s.headerAction}
        >
          <Icon size={22} source="pencil" color={theme.colors.onBackground} />
        </Pressable>
      }
      idPrefix="hike-details"
      hikeIdentifier={hike.identifier}
      coordinates={hike.coordinates}
      onOpenMap={openFollowMap}
      hikeLength={hike.hikeLength}
      duration={hike.duration}
      facts={[{ label: t("hike.created"), value: formatDate(hike.createdAt) }]}
      info={hike}
      media={
        <ImageStrip
          title={t("hike.images")}
          images={images}
          edit={{
            max: MAX_HIKE_IMAGES,
            emptyHint: t("hike.addImagesHint", { max: MAX_HIKE_IMAGES }),
            uploadingCount: hikeImages.uploadingCount,
            onAdd: unlessBanned(() => void addImages()),
            onRemove: (image) => setDialog({ name: "deleteImage", imageIdentifier: image.identifier }),
          }}
        />
      }
      beforeActions={
        <>
          {recipients.length > 0 && (
            <ShareRecipientsRow recipients={recipients} onPress={() => setDialog({ name: "recipients" })} />
          )}
          <PublishHikeCard
            isPending={hasPendingSubmission}
            published={published}
            atPendingLimit={atPendingLimit}
            onPublish={unlessBanned(() => setDialog({ name: "publish" }))}
          />
        </>
      }
      actions={
        <>
          <SlimButton
            testID="hike-share"
            style={s.button}
            mode="contained"
            icon="share"
            onPress={unlessBanned(() => setDialog({ name: "share" }))}
          >
            {t("hike.share")}
          </SlimButton>
          <SlimButton
            testID="hike-delete"
            style={s.button}
            mode="outlined"
            icon="delete"
            disabled={deleteMutation.isPending}
            onPress={() => setDialog({ name: "delete" })}
          >
            {t("hike.delete")}
          </SlimButton>
        </>
      }
    >
      <AlertDialog
        visible={dialog?.name === "delete"}
        onDismiss={closeDialog}
        title={t("hike.deleteTitle")}
        infoText={[
          t("hike.deleteConfirm"),
          t("hike.deleteSharedNote"),
          ...(hasSubmission ? [t("hike.deleteSubmissionNote")] : []),
        ]}
        icon="delete-outline"
        tone="danger"
        irreversible
        confirmText={t("hike.delete")}
        cancelText={t("common.cancel")}
        onConfirm={handleDelete}
      />
      <AlertDialog
        visible={dialog?.name === "deleteImage"}
        onDismiss={closeDialog}
        title={t("hike.deleteImageTitle")}
        infoText={[
          t("hike.deleteImageConfirm"),
          ...(hasPendingSubmission ? [t("hike.deleteImageSubmissionNote")] : []),
        ]}
        icon="image-remove-outline"
        tone="danger"
        irreversible
        confirmText={t("common.delete")}
        cancelText={t("common.cancel")}
        onConfirm={() => {
          if (dialog?.name === "deleteImage") hikeImages.deleteImage(dialog.imageIdentifier);
          closeDialog();
        }}
      />
      <AccountBannedDialog visible={dialog?.name === "banned"} onDismiss={closeDialog} />
      <ShareRecipientsDialog
        visible={dialog?.name === "recipients"}
        recipients={recipients}
        onDismiss={closeDialog}
        onShareMore={unlessBanned(() => setDialog({ name: "share" }))}
      />
      <ShareHikeModal
        visible={dialog?.name === "share"}
        onDismiss={closeDialog}
        defaultValues={{
          gettingThere: hike.gettingThere ?? undefined,
          parkingInfo: hike.parkingInfo ?? undefined,
          description: hike.description ?? undefined,
        }}
        onShare={handleShare}
        isPending={shareMutation.isPending || updateMutation.isPending}
        preselectedNickNames={shareWithName ? [shareWithName] : undefined}
      />
      {dialog?.name === "publish" && (
        <PublishHikeModal hike={hike} nickName={user.data?.nickName ?? ""} onDismiss={() => closeIfOpen("publish")} />
      )}
      {dialog?.name === "edit" && (
        <EditHikeModal hike={hike} onDismiss={closeDialog} onSave={handleEdit} isPending={updateMutation.isPending} />
      )}
    </HikeDetailLayout>
  );
}

const s = StyleSheet.create({
  headerAction: {
    padding: 6,
  },
  button: {
    flex: 1,
    borderRadius: BORDER_RADIUS,
  },
});
