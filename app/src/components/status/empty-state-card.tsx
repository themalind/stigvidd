// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import IconBadge from "@/components/display/icon-badge";
import SectionPanel from "@/components/layout/section-panel";
import { BORDER_RADIUS } from "@/constants/constants";
import { ParseKeys } from "i18next";
import { ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { Button, Text, useTheme } from "react-native-paper";

// Splitting on it puts the bold parts at the odd indexes.
const BOLD = /<b>(.*?)<\/b>/;

export interface EmptyStateCardProps {
  icon: ComponentProps<typeof IconBadge>["icon"];
  titleKey: ParseKeys;
  bodyKey: ParseKeys;
  // A step marks the name of a button with <b>.
  stepKeys: readonly ParseKeys[];
  action?: { labelKey: ParseKeys; onPress: () => void };
}

export default function EmptyStateCard({ icon, titleKey, bodyKey, stepKeys, action }: EmptyStateCardProps) {
  const theme = useTheme();
  const { t } = useTranslation();

  return (
    <SectionPanel testID="empty-state-card" style={s.card}>
      <View style={s.intro}>
        <IconBadge icon={icon} />
        <View style={s.introText}>
          <Text accessibilityRole="header" style={s.title}>
            {t(titleKey)}
          </Text>
          <Text style={[s.body, { color: theme.colors.onSurfaceVariant }]}>{t(bodyKey)}</Text>
        </View>
      </View>
      <View style={s.steps}>
        <Text style={s.stepsHeading}>{t("emptyState.howTo")}</Text>
        {stepKeys.map((stepKey, index) => (
          <View key={stepKey} style={s.step}>
            <View style={[s.stepNumber, { backgroundColor: theme.colors.primaryContainer }]}>
              <Text style={[s.stepNumberText, { color: theme.colors.onPrimaryContainer }]}>{index + 1}</Text>
            </View>
            <Text style={s.stepText}>
              {t(stepKey)
                .split(BOLD)
                .map((part, i) =>
                  i % 2 === 1 ? (
                    <Text key={i} style={s.bold}>
                      {part}
                    </Text>
                  ) : (
                    part
                  ),
                )}
            </Text>
          </View>
        ))}
      </View>
      {action && (
        <Button testID="empty-state-action" mode="contained" style={s.button} onPress={action.onPress}>
          {t(action.labelKey)}
        </Button>
      )}
    </SectionPanel>
  );
}

const s = StyleSheet.create({
  // keep-comment: the lists it sits in already pad their content
  card: {
    marginHorizontal: 0,
    paddingVertical: 20,
    paddingHorizontal: 16,
    gap: 20,
  },
  intro: {
    flexDirection: "row",
    gap: 14,
  },
  introText: {
    flex: 1,
    gap: 6,
  },
  title: {
    fontSize: 17,
    lineHeight: 23,
    fontFamily: "Inter_600SemiBold",
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
  },
  steps: {
    gap: 12,
  },
  stepsHeading: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  step: {
    flexDirection: "row",
    gap: 12,
  },
  stepNumber: {
    minWidth: 24,
    minHeight: 24,
    borderRadius: BORDER_RADIUS,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "flex-start",
  },
  stepNumberText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
  },
  stepText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 24,
  },
  bold: {
    fontFamily: "Inter_600SemiBold",
  },
  button: {
    borderRadius: BORDER_RADIUS,
  },
});
