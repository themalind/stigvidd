// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { BORDER_RADIUS } from "@/constants/constants";
import { useBadgeText } from "@/hooks/achievements/useBadgeText";
import { Badge } from "@/utils/achievements/badges";
import { Pressable, StyleSheet, View } from "react-native";
import { Icon, Text, useTheme } from "react-native-paper";

interface Props {
  testID: string;
  name: string;
  // keep-comment: the badge that gave the title; none for "no title"
  badge?: Badge;
  selected: boolean;
  onPress: () => void;
}

export default function TitleOption({ testID, name, badge, selected, onPress }: Props) {
  const theme = useTheme();

  return (
    <Pressable
      testID={testID}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={[s.option, selected && { backgroundColor: theme.colors.surfaceVariant }]}
    >
      <Icon
        source={selected ? "radiobox-marked" : "radiobox-blank"}
        size={22}
        color={selected ? theme.colors.primary : theme.colors.onSurfaceVariant}
      />
      <View style={s.texts}>
        <Text variant="titleSmall">{name}</Text>
        {badge && <Condition badge={badge} />}
      </View>
    </Pressable>
  );
}

function Condition({ badge }: { badge: Badge }) {
  const theme = useTheme();
  const { condition } = useBadgeText(badge);

  return (
    <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
      {condition}
    </Text>
  );
}

const s = StyleSheet.create({
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 48,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: BORDER_RADIUS,
  },
  texts: {
    flex: 1,
  },
});
