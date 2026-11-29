// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { getObstacleIssueTypes, updateTrailObstacle } from "@/api/trail-obstacles";
import { asTranslationKey } from "@/i18n";
import { showErrorAtom, showSuccessAtom } from "@/atoms/snackbar-atoms";
import CountedTextInput from "@/components/form/counted-text-input";
import SelectInput from "@/components/form/select-input";
import { imageEdit, storedFormImages } from "@/utils/image/form-images";
import { BORDER_RADIUS, MAX_OBSTACLE_DESCRIPTION_LENGTH } from "@/constants/constants";
import { useModalKeyboardLift } from "@/hooks/useModalKeyboardLift";
import { TrailObstacle, TrailObstacleImage, UpdateTrailObstacleRequest } from "@/data/types";
import AddObstacleImages from "./add-obstacle-images";
import { DESCRIPTION_OR_IMAGE, hasDescriptionOrImage, obstacleFields } from "./obstacle-fields";
import issueTypeParser from "@/components/trail/issue-type-parser";
import { MaterialIcons } from "@expo/vector-icons";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ISSUE_TYPES_STALE_TIME } from "@/constants/cache";
import ModalScrim from "@/components/dialog/modal-scrim";
import { useSetAtom } from "jotai";
import { useLayoutEffect, useRef } from "react";
import { Controller, SubmitHandler, useForm } from "react-hook-form";
import { Dimensions, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Button, Modal, Portal, Text, useTheme } from "react-native-paper";
import { useTranslation } from "react-i18next";
import { z } from "zod";

const updateObstacleFields = obstacleFields.refine(hasDescriptionOrImage, DESCRIPTION_OR_IMAGE);

type FormFields = z.infer<typeof updateObstacleFields>;

const { width } = Dimensions.get("screen");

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
  const { modalStyle, maxHeight } = useModalKeyboardLift(0.6);
  const setErrorMsg = useSetAtom(showErrorAtom);
  const setSuccessMsg = useSetAtom(showSuccessAtom);
  const queryClient = useQueryClient();

  const { data: issueTypes } = useQuery({
    queryKey: ["issueTypes", "obstacle"],
    queryFn: () => getObstacleIssueTypes(),
    staleTime: ISSUE_TYPES_STALE_TIME,
  });

  const { mutate, isPending } = useMutation({
    mutationFn: (request: UpdateTrailObstacleRequest) => updateTrailObstacle(obstacleIdentifier, request),
    onSuccess: (updated, request) => {
      // keep-comment: written before the refetch, so a form reopened before it lands starts from the saved text and photos
      queryClient.setQueriesData<TrailObstacle[]>({ queryKey: ["obstacles", trailIdentifier] }, (obstacles) =>
        obstacles?.map((o) => (o.identifier === obstacleIdentifier ? (updated ?? withEdit(o, request)) : o)),
      );
      void queryClient.invalidateQueries({ queryKey: ["obstacles", trailIdentifier] });
      onDismiss();
      setSuccessMsg(t("obstacle.updated"));
    },
    onError: () => {
      setErrorMsg(t("obstacle.updateError"));
    },
  });

  const {
    control,
    handleSubmit,
    reset,
    trigger,
    formState: { errors, isSubmitted },
  } = useForm<FormFields>({
    resolver: zodResolver(updateObstacleFields),
    defaultValues: {
      description: initialDescription,
      images: storedFormImages(initialImages),
      issueType: initialIssueType,
    },
  });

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
    <Portal>
      {visible && <ModalScrim />}
      <Modal
        style={modalStyle}
        contentContainerStyle={[s.modalContainerStyle, { backgroundColor: theme.colors.surface, height: maxHeight }]}
        visible={visible}
        onDismiss={onDismiss}
      >
        <View style={s.modalContentContainer}>
          <View style={s.header}>
            <View style={s.headerLeft}>
              <MaterialIcons name="edit-note" size={28} color={theme.colors.onSurface} />
              <Text style={s.title}>{t("obstacle.editTitle")}</Text>
            </View>
            <Pressable hitSlop={12} onPress={onDismiss}>
              <MaterialIcons name="close" size={24} color={theme.colors.onSurface} />
            </Pressable>
          </View>

          <ScrollView keyboardShouldPersistTaps="handled" style={s.scrollView} contentContainerStyle={s.scrollContent}>
            <View style={s.fieldGroup}>
              <Text style={[s.fieldLabel, { color: theme.colors.onSurfaceVariant }]}>
                {t("obstacle.selectCategory")}
              </Text>
              {!!issueTypes?.length && (
                <Controller
                  control={control}
                  name="issueType"
                  render={({ field: { onChange, value } }) => (
                    <SelectInput
                      selectedValue={value}
                      onValueChange={onChange}
                      options={issueTypes.map((type) => ({ label: issueTypeParser(type), value: type }))}
                    />
                  )}
                />
              )}
              {errors.issueType?.message && (
                <Text style={{ color: theme.colors.error }}>{t(asTranslationKey(errors.issueType.message))}</Text>
              )}
            </View>

            <View style={s.fieldGroup}>
              <Text style={[s.fieldLabel, { color: theme.colors.onSurfaceVariant }]}>
                {t("obstacle.descriptionMax")}
              </Text>
              <Controller
                control={control}
                name="description"
                render={({ field: { onChange, onBlur, value } }) => (
                  <CountedTextInput
                    testID="obstacle-update-description"
                    mode="outlined"
                    error={!!errors.description}
                    style={[s.textInput, { backgroundColor: theme.colors.surfaceVariant }]}
                    onBlur={onBlur}
                    onChangeText={onChange}
                    value={value}
                    maxLength={MAX_OBSTACLE_DESCRIPTION_LENGTH}
                    label={t("obstacle.description")}
                    autoCapitalize="sentences"
                    multiline
                    scrollEnabled={false}
                    textAlignVertical="top"
                    theme={{ colors: { primary: theme.colors.onSurface } }}
                  />
                )}
              />
              {errors.description && (
                <Text style={[s.bold, { color: theme.colors.error }]}>
                  {errors.description.message ? t(asTranslationKey(errors.description.message)) : ""}
                </Text>
              )}
            </View>

            <View style={s.fieldGroup}>
              <Text style={[s.fieldLabel, { color: theme.colors.onSurfaceVariant }]}>{t("obstacle.imagesLabel")}</Text>
              <Controller
                control={control}
                name="images"
                render={({ field: { onChange, value } }) => (
                  <AddObstacleImages
                    images={value}
                    onChange={(images) => {
                      onChange(images);
                      // keep-comment: the either-or error sits on description, which an images change does not revalidate
                      if (isSubmitted) void trigger("description");
                    }}
                  />
                )}
              />
            </View>
          </ScrollView>

          <Button
            testID="obstacle-update-submit"
            onPress={() => handleSubmit(onSubmit)()}
            mode="contained"
            style={s.button}
            disabled={isPending}
          >
            {isPending ? t("common.saving") : t("common.save")}
          </Button>
        </View>
      </Modal>
    </Portal>
  );
}

const s = StyleSheet.create({
  modalContainerStyle: {
    justifyContent: "flex-start",
    borderRadius: BORDER_RADIUS,
    padding: 15,
  },
  modalContentContainer: {
    flex: 1,
    gap: 40,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    gap: 40,
  },
  textInput: {
    width: width * 0.92,
    minHeight: 80,
  },
  header: {
    flexDirection: "row",
    gap: 5,
    alignItems: "center",
    paddingTop: 10,
    justifyContent: "space-between",
  },
  headerLeft: {
    flexDirection: "row",
    gap: 15,
    alignItems: "center",
  },
  title: {
    fontWeight: "700",
    fontSize: 18,
    letterSpacing: 0.4,
  },
  bold: {
    fontWeight: "700",
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  fieldGroup: {
    gap: 5,
  },
  button: {
    borderRadius: BORDER_RADIUS,
  },
});
