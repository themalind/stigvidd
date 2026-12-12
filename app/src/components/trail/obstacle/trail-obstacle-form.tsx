// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { createTrailObstacle } from "@/api/trail-obstacles";
import { useTrailCoordinates } from "@/hooks/trail/useTrailCoordinates";
import { showErrorAtom, showSuccessAtom } from "@/atoms/snackbar-atoms";
import { queryKeys } from "@/constants/query-keys";
import { DESCRIPTION_OR_IMAGE, hasDescriptionOrImage, obstacleFields } from "./obstacle-fields";
import ObstacleFormFields from "./obstacle-form-fields";
import FormModal from "@/components/dialog/form-modal";
import { useRetryKey } from "@/hooks/useRetryKey";
import { CreateTrailObstacleRequest } from "@/data/types";
import CoordinateParser from "@/utils/geo/coordinate-parser";
import { isNearTrail } from "@/utils/geo/haversine";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as ExpoLinking from "expo-linking";
import * as Location from "expo-location";
import { useSetAtom } from "jotai";
import { useState } from "react";
import { Controller, FormProvider, SubmitHandler, useForm, useWatch } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { StyleSheet, Switch, View } from "react-native";
import { ActivityIndicator, Surface, Text, useTheme } from "react-native-paper";
import { z } from "zod";
import { logger } from "../../../services/logger";

const newObstacleFields = obstacleFields
  .extend({
    useLocation: z.boolean().optional(),
    incidentLatitude: z.number().nullable().optional(),
    incidentLongitude: z.number().nullable().optional(),
  })
  .refine(hasDescriptionOrImage, DESCRIPTION_OR_IMAGE);

type FormFields = z.infer<typeof newObstacleFields>;

interface Props {
  trailIdentifier: string;
  visible: boolean;
  onDismiss: () => void;
}

export default function TrailObstacleForm({ trailIdentifier, visible, onDismiss }: Props) {
  const { t } = useTranslation();
  const [isLocating, setIsLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);

  const theme = useTheme();
  const setErrorMsg = useSetAtom(showErrorAtom);
  const setSuccessMsg = useSetAtom(showSuccessAtom);
  const queryClient = useQueryClient();
  const { keyFor, forget } = useRetryKey();

  const { data: trailCords } = useTrailCoordinates(trailIdentifier, { enabled: visible });

  const { mutate, isPending } = useMutation({
    mutationFn: (obstacle: CreateTrailObstacleRequest) => createTrailObstacle(obstacle),
    onSuccess: () => {
      forget();
      void queryClient.invalidateQueries({ queryKey: queryKeys.obstacles.ofTrail(trailIdentifier) });
      form.reset();
      setLocationError(null);
      onDismiss();
      setSuccessMsg(t("obstacle.reportSuccess"));
    },
    onError: () => {
      setErrorMsg(t("obstacle.reportError"));
    },
  });

  const parsed = trailCords ? CoordinateParser({ data: trailCords.coordinates, identifier: trailIdentifier }) : [];
  const form = useForm<FormFields>({
    resolver: zodResolver(newObstacleFields),
    defaultValues: {
      description: "",
      images: [],
      issueType: "Other",
      useLocation: false,
      incidentLatitude: null,
      incidentLongitude: null,
    },
  });
  const { control, handleSubmit, setValue } = form;
  const locationChosen = useWatch({ control, name: "useLocation" });

  const onSubmit: SubmitHandler<FormFields> = (data) => {
    const newObstacle = {
      trailIdentifier,
      description: data.description,
      issueType: data.issueType,
      incidentLatitude: data.incidentLatitude ?? null,
      incidentLongitude: data.incidentLongitude ?? null,
      imageUris: data.images.map((image) => image.uri),
    };

    mutate({ ...newObstacle, clientRequestId: keyFor(newObstacle) });
  };

  const handleLocationToggle = async (enabled: boolean, onChange: (val: boolean) => void) => {
    if (!enabled) {
      onChange(false);
      setValue("incidentLatitude", null);
      setValue("incidentLongitude", null);
      setLocationError(null);
      return;
    }

    setIsLocating(true);
    setLocationError(null);

    try {
      const { granted } = await Location.getForegroundPermissionsAsync();

      if (!granted) {
        setLocationError(t("obstacle.locationPermissionMissing"));
        await ExpoLinking.openSettings();
        return;
      }

      const location =
        (await Location.getLastKnownPositionAsync({ maxAge: 30000, requiredAccuracy: 100 })) ??
        (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));

      if (parsed.length === 0 || !isNearTrail(location.coords.latitude, location.coords.longitude, parsed)) {
        setLocationError(t("obstacle.notOnTrail"));
        return;
      }

      onChange(true);
      setValue("incidentLatitude", location.coords.latitude);
      setValue("incidentLongitude", location.coords.longitude);
    } catch (e) {
      logger.warn("Could not read the current position for an obstacle report", { error: String(e) });
      setLocationError(t("obstacle.locationError"));
    } finally {
      setIsLocating(false);
    }
  };

  return (
    <FormModal
      visible={visible}
      onDismiss={onDismiss}
      title={t("obstacle.reportTitle")}
      icon="warning-amber"
      iconColor={theme.colors.error}
      intro={
        <Surface style={s.surface}>
          <Text style={[s.infoLabel, { color: theme.colors.onSurfaceVariant }]}>{t("obstacle.formInfo1")}</Text>
          <Text style={[s.infoBody, { color: theme.colors.onSurfaceVariant }]}>{t("obstacle.formInfo2")}</Text>
        </Surface>
      }
      submitLabel={isPending ? t("common.sending") : t("common.send")}
      submitTestID="obstacle-submit"
      isPending={isPending}
      onSubmit={() => handleSubmit(onSubmit)()}
    >
      <FormProvider {...form}>
        <ObstacleFormFields />
      </FormProvider>
      <View style={s.locationRow}>
        <Text style={[s.locationLabel, { color: theme.colors.onSurfaceVariant }]}>{t("obstacle.shareLocation")}</Text>
        <Controller
          control={control}
          name="useLocation"
          render={({ field: { value, onChange } }) => (
            <Switch
              testID="obstacle-location-switch"
              trackColor={{ false: theme.colors.outlineVariant, true: theme.colors.tertiary }}
              thumbColor={value ? theme.colors.outlineVariant : theme.colors.tertiary}
              style={s.switch}
              value={value || isLocating}
              disabled={isLocating}
              onValueChange={(enabled) => handleLocationToggle(enabled, onChange)}
            />
          )}
        />
      </View>
      {isLocating && (
        <View style={s.locatingRow}>
          <ActivityIndicator size="small" color={theme.colors.tertiary} />
          <Text style={{ color: theme.colors.onSurfaceVariant }}>{t("obstacle.locating")}</Text>
        </View>
      )}
      {!isLocating && locationChosen && <Text>{t("obstacle.locationAttached")}</Text>}
      {locationError && <Text style={[s.bold, { color: theme.colors.error }]}>{locationError}</Text>}
    </FormModal>
  );
}

const s = StyleSheet.create({
  surface: {
    padding: 10,
    gap: 5,
  },
  bold: {
    fontWeight: "700",
  },
  infoLabel: {
    fontSize: 11,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  infoBody: {
    fontSize: 13,
    lineHeight: 20,
  },
  locationRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    justifyContent: "space-between",
    padding: 5,
  },
  locationLabel: {
    fontSize: 11,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  locatingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  switch: {
    transform: [{ scaleX: 1.1 }, { scaleY: 1.1 }],
  },
});
