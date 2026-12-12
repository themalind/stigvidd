// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { updateTrailObstacle } from "@/api/trail-obstacles";
import { showErrorAtom, showSuccessAtom } from "@/atoms/snackbar-atoms";
import { queryKeys } from "@/constants/query-keys";
import { imageEdit, storedFormImages } from "@/utils/image/form-images";
import { TrailObstacle, TrailObstacleImage, UpdateTrailObstacleRequest } from "@/data/types";
import { DESCRIPTION_OR_IMAGE, hasDescriptionOrImage, obstacleFields } from "./obstacle-fields";
import ObstacleFormFields from "./obstacle-form-fields";
import FormModal from "@/components/dialog/form-modal";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useSetAtom } from "jotai";
import { useLayoutEffect, useRef } from "react";
import { FormProvider, SubmitHandler, useForm } from "react-hook-form";
import { useTheme } from "react-native-paper";
import { useTranslation } from "react-i18next";
import { z } from "zod";

const updateObstacleFields = obstacleFields.refine(hasDescriptionOrImage, DESCRIPTION_OR_IMAGE);

type FormFields = z.infer<typeof updateObstacleFields>;

const NO_IMAGES: TrailObstacleImage[] = [];

function withEdit(obstacle: TrailObstacle, edit: UpdateTrailObstacleRequest): TrailObstacle {
  return { ...obstacle, description: edit.description, issueType: edit.issueType };
}

interface Props {
  obstacleIdentifier: string;
  trailIdentifier: string;
  initialDescription: string;
  initialIssueType: string;
  initialImages?: TrailObstacleImage[];
  visible: boolean;
  onDismiss: () => void;
}

export default function TrailObstacleUpdateForm({
  obstacleIdentifier,
  trailIdentifier,
  initialDescription,
  initialIssueType,
  initialImages = NO_IMAGES,
  visible,
  onDismiss,
}: Props) {
  const theme = useTheme();
  const { t } = useTranslation();
  const setErrorMsg = useSetAtom(showErrorAtom);
  const setSuccessMsg = useSetAtom(showSuccessAtom);
  const queryClient = useQueryClient();

  const { mutate, isPending } = useMutation({
    mutationFn: (request: UpdateTrailObstacleRequest) => updateTrailObstacle(obstacleIdentifier, request),
    onSuccess: (updated, request) => {
      // keep-comment: written before the refetch, so a form reopened before it lands starts from the saved text and photos
      queryClient.setQueriesData<TrailObstacle[]>(
        { queryKey: queryKeys.obstacles.ofTrail(trailIdentifier) },
        (obstacles) =>
          obstacles?.map((o) => (o.identifier === obstacleIdentifier ? (updated ?? withEdit(o, request)) : o)),
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.obstacles.ofTrail(trailIdentifier) });
      onDismiss();
      setSuccessMsg(t("obstacle.updated"));
    },
    onError: () => {
      setErrorMsg(t("obstacle.updateError"));
    },
  });

  const form = useForm<FormFields>({
    resolver: zodResolver(updateObstacleFields),
    defaultValues: {
      description: initialDescription,
      images: storedFormImages(initialImages),
      issueType: initialIssueType,
    },
  });
  const { handleSubmit, reset } = form;

  // keep-comment: defaultValues are read once at mount, so each opening starts from the obstacle as it is now;
  // keep-comment: only on opening, so a refetch while the form is open does not wipe what is being typed
  // keep-comment: a layout effect, so the first frame of the opened form already holds the current text
  const wasVisible = useRef(visible);
  // keep-comment: removals are what left the form since opening, so a photo a refetch added meanwhile is not taken away
  const openedWithImages = useRef(initialImages);
  useLayoutEffect(() => {
    if (visible && !wasVisible.current) {
      openedWithImages.current = initialImages;
      reset({ description: initialDescription, images: storedFormImages(initialImages), issueType: initialIssueType });
    }
    wasVisible.current = visible;
  }, [visible, initialDescription, initialImages, initialIssueType, reset]);

  const onSubmit: SubmitHandler<FormFields> = (data) => {
    mutate({
      description: data.description,
      issueType: data.issueType,
      ...imageEdit(openedWithImages.current, data.images),
    });
  };

  return (
    <FormModal
      visible={visible}
      onDismiss={onDismiss}
      title={t("obstacle.editTitle")}
      icon="edit-note"
      iconColor={theme.colors.onSurface}
      iconSize={28}
      submitLabel={isPending ? t("common.saving") : t("common.save")}
      submitTestID="obstacle-update-submit"
      isPending={isPending}
      onSubmit={() => handleSubmit(onSubmit)()}
    >
      <FormProvider {...form}>
        <ObstacleFormFields />
      </FormProvider>
    </FormModal>
  );
}
