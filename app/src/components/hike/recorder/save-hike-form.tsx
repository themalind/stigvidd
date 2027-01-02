// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import CountedTextInput from "@/components/form/counted-text-input";
import Map from "@/components/map/map";
import { routeCasingPaint } from "@/components/map/marker-styles";
import { toRange } from "@/components/map/route-trimmer";
import { BORDER_RADIUS, MAX_HIKE_NAME_LENGTH } from "@/constants/constants";
import { ActiveHike } from "@/data/types";
import { useSaveHike } from "@/hooks/hike/useSaveHike";
import { asTranslationKey } from "@/i18n";
import { formatWalkedKm } from "@/utils/format/format-distance";
import FormattedTime from "@/utils/format/format-time-from-ms";
import { lineStringFromPositions } from "@/utils/geo/geojson";
import getBoundsFromTrail from "@/utils/geo/get-bounds-from-trail";
import { canSaveHike, hikeRequest } from "@/components/hike/hike-request";
import { recomputeTrimmedHike, Trim } from "@/components/hike/trim-hike";
import { MaterialIcons } from "@expo/vector-icons";
import { Slider } from "@miblanchard/react-native-slider";
import { zodResolver } from "@hookform/resolvers/zod";
import { Camera, type CameraRef, GeoJSONSource, Layer } from "@maplibre/maplibre-react-native";
import { router, useNavigationContainerRef } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import { Controller, SubmitHandler, useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import { Divider, Text, useTheme } from "react-native-paper";
import { z } from "zod";

interface Props {
  hike: ActiveHike;
  onDismiss: () => void;
  onSaveSuccess: () => void | Promise<void>;
  // keep-comment: saves a recording that has its name already, so only the trim is asked for
  onSave?: (trim: Trim) => void;
}

const saveHikeFields = z.object({
  // keep-comment: no required message, since the field defaults to "" and min(3) catches it
  hikeName: z.string().min(3, "hike.nameTooShort").max(MAX_HIKE_NAME_LENGTH, "hike.nameTooLong"),
});

const MY_HIKES = "/(tabs)/(profile-stack)/user/my-hikes";

type NavState = { index?: number; routes: readonly { name: string; state?: NavState }[] };

const focusedRouteName = (state: NavState | undefined): string | undefined => {
  const route = state?.routes[state.index ?? 0];
  return route?.state ? focusedRouteName(route.state) : route?.name;
};

type SaveHikeFormData = z.infer<typeof saveHikeFields>;

export default function SaveHikeForm({ hike, onDismiss, onSaveSuccess, onSave }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const cameraRef = useRef<CameraRef>(null);
  const navigation = useNavigationContainerRef();

  const { saveHike, isSaving } = useSaveHike(() => {
    const cleared = onSaveSuccess();
    onDismiss();
    // keep-comment: dismissTo is dropped from another tab (docs/notes/router-push-into-unmounted-tab-has-no-back.md), and the dialog can be closed while it saves
    if (focusedRouteName(navigation.getRootState()) === "user/create-hike") {
      router.dismissTo(MY_HIKES);
    } else {
      router.replace(MY_HIKES);
    }
    return cleared;
  });

  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<SaveHikeFormData>({
    resolver: zodResolver(saveHikeFields),
    defaultValues: { hikeName: "" },
  });

  const totalPoints = useMemo(
    () => hike.segments.reduce((sum, segment) => sum + segment.coordinates.length, 0),
    [hike.segments],
  );

  const [trim, setTrim] = useState<Trim>(() => [0, Math.max(0, totalPoints - 1)]);

  const trimmed = useMemo(() => recomputeTrimmedHike(hike.segments, trim[0], trim[1]), [hike.segments, trim]);

  const canTrim = totalPoints > 2;

  const canSave = canSaveHike(trimmed);

  const submit: SubmitHandler<SaveHikeFormData> = (data) => saveHike(hikeRequest(hike, data.hikeName, trimmed), hike);

  const fullPositions = useMemo<GeoJSON.Position[]>(
    () =>
      hike.segments.flatMap((segment) =>
        segment.coordinates.map((c) => [c.data.longitude, c.data.latitude] as GeoJSON.Position),
      ),
    [hike.segments],
  );
  const keptPositions = useMemo<GeoJSON.Position[]>(
    () => trimmed.coordinates.map((c) => [c.longitude, c.latitude] as GeoJSON.Position),
    [trimmed.coordinates],
  );

  const fullShape = useMemo(() => lineStringFromPositions(fullPositions), [fullPositions]);
  const keptShape = useMemo(() => lineStringFromPositions(keptPositions), [keptPositions]);
  const bounds = useMemo(() => getBoundsFromTrail(fullPositions), [fullPositions]);

  const fitToRoute = useCallback(() => {
    if (bounds)
      cameraRef.current?.fitBounds(bounds, { padding: { top: 30, right: 30, bottom: 30, left: 30 }, duration: 0 });
  }, [bounds]);

  const submitIfValid = handleSubmit(submit);

  return (
    <View style={s.container}>
      {!onSave && (
        <Controller
          name="hikeName"
          control={control}
          render={({ field: { onChange, onBlur, value } }) => (
            <CountedTextInput
              testID="save-hike-name"
              error={!!errors.hikeName}
              style={{ backgroundColor: theme.colors.surface }}
              onChangeText={onChange}
              onBlur={onBlur}
              value={value}
              label={t("hike.name")}
              mode="outlined"
              maxLength={MAX_HIKE_NAME_LENGTH}
            />
          )}
        />
      )}
      {errors.hikeName?.message && (
        <Text style={[s.errorText, { color: theme.colors.error }]}>{t(asTranslationKey(errors.hikeName.message))}</Text>
      )}

      <View style={[s.statsCard, { backgroundColor: theme.colors.outlineVariant }]}>
        <View style={s.statItem}>
          <Text variant="labelSmall" style={[s.statLabel, { color: theme.colors.onSurfaceVariant }]}>
            {t("hike.distance")}
          </Text>
          <Text variant="headlineSmall" style={s.statValue}>
            {trimmed.distance > 100 ? formatWalkedKm(trimmed.distance) : `${trimmed.distance} m`}
          </Text>
        </View>
        <Divider style={[s.statDivider, { backgroundColor: theme.colors.outline }]} />
        <View style={s.statItem}>
          <Text variant="labelSmall" style={[s.statLabel, { color: theme.colors.onSurfaceVariant }]}>
            {t("hike.time")}
          </Text>
          <Text variant="headlineSmall" style={s.statValue}>
            {FormattedTime(trimmed.duration)}
          </Text>
        </View>
      </View>

      {fullPositions.length > 0 && (
        <View style={s.mapContainer}>
          <Map style={s.map} showsUserLocation={false} onDidFinishLoadingMap={fitToRoute}>
            <Camera ref={cameraRef} />
            <GeoJSONSource id="save-hike-route-full" data={fullShape}>
              <Layer
                type="line"
                id="save-hike-route-full-casing"
                layout={{ "line-join": "round", "line-cap": "round" }}
                paint={routeCasingPaint(3)}
              />
              <Layer
                type="line"
                id="save-hike-route-full-line"
                layout={{ "line-join": "round", "line-cap": "round" }}
                paint={{ "line-color": theme.colors.outline, "line-width": 3 }}
              />
            </GeoJSONSource>
            {keptPositions.length > 1 && (
              <GeoJSONSource id="save-hike-route-kept" data={keptShape}>
                <Layer
                  type="line"
                  id="save-hike-route-kept-casing"
                  layout={{ "line-join": "round", "line-cap": "round" }}
                  paint={routeCasingPaint(4)}
                />
                <Layer
                  type="line"
                  id="save-hike-route-kept-line"
                  layout={{ "line-join": "round", "line-cap": "round" }}
                  paint={{ "line-color": theme.colors.primary, "line-width": 4 }}
                />
              </GeoJSONSource>
            )}
          </Map>
        </View>
      )}

      {canTrim && (
        <View style={s.trimSection}>
          <Text variant="bodySmall" style={s.trimLabel}>
            {t("hike.trimRoute")}
          </Text>
          <Slider
            value={trim}
            minimumValue={0}
            maximumValue={totalPoints - 1}
            step={1}
            minimumTrackTintColor={theme.colors.primary}
            maximumTrackTintColor={theme.colors.outline}
            thumbTintColor={theme.colors.primary}
            onValueChange={(value) => setTrim(toRange(value))}
          />
          <Text variant="bodySmall" style={[s.trimHint, { color: theme.colors.onSurfaceVariant }]}>
            {t("hike.trimHint")}
          </Text>
        </View>
      )}

      {!canSave && <Text style={[s.errorText, { color: theme.colors.error }]}>{t("hike.trimTooShort")}</Text>}

      <View style={s.actions}>
        <Pressable
          testID="save-hike-back"
          accessibilityRole="button"
          style={[s.actionButton, { backgroundColor: theme.colors.outlineVariant }]}
          disabled={isSaving}
          onPress={onDismiss}
        >
          <MaterialIcons name="arrow-back" size={22} color={theme.colors.onSurface} />
          <Text style={s.buttonText}>{t("hike.goBack")}</Text>
        </Pressable>
        <Pressable
          testID="save-hike-submit"
          accessibilityRole="button"
          style={[
            s.actionButton,
            { backgroundColor: theme.colors.primary },
            (isSaving || !canSave) && s.disabledButton,
          ]}
          disabled={isSaving || !canSave}
          onPress={() => (onSave ? onSave(trim) : void submitIfValid())}
        >
          <MaterialIcons name="save" size={22} color={theme.colors.onPrimary} />
          <Text style={[s.buttonText, { color: theme.colors.onPrimary }]}>
            {isSaving ? t("common.saving") : t("common.save")}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  container: {
    gap: 12,
  },
  errorText: {
    fontSize: 12,
    paddingLeft: 4,
  },
  statsCard: {
    flexDirection: "row",
    borderRadius: BORDER_RADIUS,
    padding: 16,
  },
  statItem: {
    flex: 1,
    alignItems: "center",
    gap: 4,
  },
  statLabel: {
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  statValue: {
    fontSize: 24,
  },
  statDivider: {
    width: 1,
    marginVertical: 4,
  },
  mapContainer: {
    height: 200,
    borderRadius: BORDER_RADIUS,
    overflow: "hidden",
  },
  map: {
    flex: 1,
  },
  trimSection: {
    gap: 4,
  },
  trimLabel: {
    fontFamily: "Inter_600SemiBold",
  },
  trimHint: {
    fontSize: 12,
  },
  actions: {
    flexDirection: "row",
    gap: 12,
  },
  actionButton: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    borderRadius: BORDER_RADIUS,
    gap: 8,
    height: 52,
  },
  disabledButton: {
    opacity: 0.5,
  },
  buttonText: {
    fontSize: 15,
    fontWeight: "600",
  },
});
