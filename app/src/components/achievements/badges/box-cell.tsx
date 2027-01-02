// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import BadgeIcon from "@/components/achievements/badge-icon";
import { BORDER_RADIUS } from "@/constants/constants";
import { useBadgeText } from "@/hooks/achievements/useBadgeText";
import { badgeState } from "@/utils/achievements/badges";
import { BoxBadge } from "@/utils/achievements/box-grid";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet } from "react-native";
import { Text, useTheme } from "react-native-paper";

interface Props {
  box: BoxBadge;
  // keep-comment: beside the question mark of a hidden box
  hint?: string;
  onPress: () => void;
}

// keep-comment: one box in the grid: coloured when filled, the number of trails that fill it when empty, a question mark when hidden
export default function BoxCell({ box, hint, onPress }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { label } = useBadgeText(box);
  const state = badgeState(box);
  const trailCount = t("badges.box.trailCount", { count: box.boxTrails?.length ?? 0 });
  const grey = { color: colors.onSurfaceVariant };

  return (
    <Pressable
      testID={`badge-${box.key}`}
      accessibilityRole="button"
      accessibilityLabel={state === "locked" ? `${label}, ${trailCount}` : label}
      onPress={onPress}
      style={[s.cell, { backgroundColor: state === "unlocked" ? colors.secondary : colors.surfaceVariant }]}
    >
      {state === "locked" ? (
        <Text style={[s.text, grey]}>{trailCount}</Text>
      ) : (
        <BadgeIcon iconKey={box.iconKey} label={label} size={32} state={state} />
      )}
      {hint && <Text style={[s.text, s.hint, grey]}>{hint}</Text>}
    </Pressable>
  );
}

const s = StyleSheet.create({
  cell: {
    flex: 1,
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingHorizontal: 4,
    borderRadius: BORDER_RADIUS,
  },
  text: {
    fontSize: 12,
    lineHeight: 16,
    textAlign: "center",
  },
  hint: {
    flexShrink: 1,
  },
});
