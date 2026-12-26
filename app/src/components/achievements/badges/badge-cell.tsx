// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import BadgeIcon from "@/components/achievements/badge-icon";
import { useBadgeText } from "@/hooks/achievements/useBadgeText";
import { Badge, badgeState } from "@/utils/achievements/badges";
import { Pressable, StyleSheet, View } from "react-native";
import { Text, useTheme } from "react-native-paper";
import BadgeProgressBar from "./badge-progress-bar";

interface Props {
  badge: Badge;
  onPress: () => void;
}

// keep-comment: one badge in the grid: coloured when unlocked, grey with progress when locked, a question mark when hidden
export default function BadgeCell({ badge, onPress }: Props) {
  const theme = useTheme();
  const { name, progress, label } = useBadgeText(badge);
  const state = badgeState(badge);

  return (
    <Pressable
      testID={`badge-${badge.key}`}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={s.cell}
    >
      <BadgeIcon iconKey={badge.iconKey} label={label} state={state} />
      {progress && (
        <View style={s.bar}>
          <BadgeProgressBar badge={badge} />
        </View>
      )}
      {/* keep-comment: Android ignores the soft hyphens in a long name unless hyphenation is on */}
      {state !== "secret" && (
        <Text android_hyphenationFrequency="normal" style={s.name}>
          {name}
        </Text>
      )}
      {progress && <Text style={[s.progress, { color: theme.colors.onSurfaceVariant }]}>{progress}</Text>}
    </Pressable>
  );
}

const s = StyleSheet.create({
  cell: {
    width: "25%",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 2,
  },
  bar: {
    width: 64,
  },
  name: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 11,
    lineHeight: 14,
    textAlign: "center",
  },
  progress: {
    fontSize: 11,
    lineHeight: 14,
    textAlign: "center",
  },
});
