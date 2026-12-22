// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { getObstacleIssueTypes } from "@/api/trail-obstacles";
import CountedTextInput from "@/components/form/counted-text-input";
import SelectInput from "@/components/form/select-input";
import issueTypeParser from "@/components/trail/issue-type-parser";
import { ISSUE_TYPES_STALE_TIME } from "@/constants/cache";
import { MAX_OBSTACLE_DESCRIPTION_LENGTH } from "@/constants/constants";
import { queryKeys } from "@/constants/query-keys";
import { asTranslationKey } from "@/i18n";
import { useQuery } from "@tanstack/react-query";
import { Controller, useFormContext, useFormState } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { Text, useTheme } from "react-native-paper";
import AddObstacleImages from "./add-obstacle-images";
import type { ObstacleFieldValues } from "./obstacle-fields";

// keep-comment: the category, description and photo fields an obstacle form shares; reads the form from a FormProvider
export default function ObstacleFormFields() {
  const theme = useTheme();
  const { t } = useTranslation();
  const { control, trigger } = useFormContext<ObstacleFieldValues>();
  // keep-comment: subscribes itself, since the form object a parent passes keeps one identity and the compiler skips re-rendering it
  const { errors, isSubmitted } = useFormState({ control });

  const { data: issueTypes } = useQuery({
    queryKey: queryKeys.obstacles.issueTypes,
    queryFn: () => getObstacleIssueTypes(),
    staleTime: ISSUE_TYPES_STALE_TIME,
  });

  return (
    <>
      <View style={s.fieldGroup}>
        <Text style={[s.fieldLabel, { color: theme.colors.onSurfaceVariant }]}>{t("obstacle.selectCategory")}</Text>
        {!!issueTypes?.length && (
          <Controller
            control={control}
            name="issueType"
            render={({ field: { onChange, value } }) => (
              <SelectInput
                testID="obstacle-category"
                title={t("obstacle.selectCategory")}
                selectedValue={value}
                onValueChange={onChange}
                options={issueTypes.map((type) => ({ label: issueTypeParser(type), value: type }))}
              />
            )}
          />
        )}
        {errors.issueType?.message && (
          <Text style={[s.bold, { color: theme.colors.error }]}>{t(asTranslationKey(errors.issueType.message))}</Text>
        )}
      </View>

      <View style={s.fieldGroup}>
        <Text style={[s.fieldLabel, { color: theme.colors.onSurfaceVariant }]}>
          {t("obstacle.descriptionLabelWithImage")}
        </Text>
        <Controller
          control={control}
          name="description"
          render={({ field: { onChange, onBlur, value } }) => (
            <CountedTextInput
              testID="obstacle-description"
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
        <Text style={[s.privacyInfo, { color: theme.colors.onSurfaceVariant }]}>
          {t("obstacle.descriptionPrivacyInfo")}
        </Text>
        {errors.description?.message && (
          <Text style={[s.bold, { color: theme.colors.error }]}>{t(asTranslationKey(errors.description.message))}</Text>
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
    </>
  );
}

const s = StyleSheet.create({
  fieldGroup: {
    gap: 5,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  textInput: {
    width: "100%",
    minHeight: 80,
  },
  privacyInfo: {
    fontSize: 12,
    lineHeight: 18,
  },
  bold: {
    fontWeight: "700",
  },
});
