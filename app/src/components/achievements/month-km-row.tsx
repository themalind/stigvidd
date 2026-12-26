// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { BADGE_CATEGORY_COLORS } from "@/constants/badge-icons";
import { BORDER_RADIUS } from "@/constants/constants";
import { MonthKm } from "@/data/types";
import { monthSummary } from "@/utils/achievements/month-km";
import { formatDistanceKm } from "@/utils/format/format-distance";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { Text, useTheme } from "react-native-paper";

const PRAISE = {
  lastMonth: { more: "achievements.moreThanLastMonth", equal: "achievements.asMuchAsLastMonth" },
  lastYear: { more: "achievements.moreThanLastYear", equal: "achievements.asMuchAsLastYear" },
} as const;

interface Props {
  kmPerMonth: MonthKm[];
}

// keep-comment: this month's km, with a flame when it is at least as far as the month it is compared with
export default function MonthKmRow({ kmPerMonth }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [now] = useState(() => new Date());
  const { km, praise } = monthSummary(kmPerMonth, now);

  return (
    <View testID="month-km" style={[s.row, { backgroundColor: theme.colors.surface }]}>
      <Text style={s.km}>{t("achievements.thisMonth", { distance: km > 0 ? formatDistanceKm(km) : "0 km" })}</Text>
      {praise && (
        <View testID="month-km-flame" style={s.praise}>
          <MaterialCommunityIcons name="fire" size={20} color={BADGE_CATEGORY_COLORS.distance} />
          <Text style={[s.praiseText, { color: theme.colors.onSurfaceVariant }]}>
            {t(PRAISE[praise.than][praise.result])}
          </Text>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  row: {
    gap: 4,
    padding: 14,
    borderRadius: BORDER_RADIUS,
  },
  km: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
  },
  praise: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  praiseText: {
    flexShrink: 1,
    fontSize: 13,
  },
});
