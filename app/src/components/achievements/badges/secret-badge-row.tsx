// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import BadgeIcon from "@/components/achievements/badge-icon";
import { BORDER_RADIUS } from "@/constants/constants";
import { useBadgeText } from "@/hooks/achievements/useBadgeText";
import { Badge, isHidden } from "@/utils/achievements/badges";
import { StyleSheet, View } from "react-native";
import { Text, useTheme } from "react-native-paper";
import BadgeProgressBar from "./badge-progress-bar";

interface Props {
  badge: Badge;
}

// keep-comment: a locked secret badge: a question mark and a hint, or what it takes when the user shows secrets
export default function SecretBadgeRow({ badge }: Props) {
  const theme = useTheme();
  const { name, condition, progress, label } = useBadgeText(badge);
  const hidden = isHidden(badge);

  return (
    <View
      testID={`badge-${badge.key}`}
      accessible
      accessibilityLabel={`${label}. ${condition}`}
      style={[s.row, { backgroundColor: theme.colors.surface }]}
    >
      <BadgeIcon iconKey={badge.iconKey} label={label} state={hidden ? "secret" : "locked"} />
      <View style={s.text}>
        <Text style={s.name}>{name}</Text>
        <Text style={[s.condition, hidden && s.hint, { color: theme.colors.onSurfaceVariant }]}>{condition}</Text>
        {progress && (
          <>
            <BadgeProgressBar badge={badge} />
            <Text style={[s.condition, { color: theme.colors.onSurfaceVariant }]}>{progress}</Text>
          </>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: BORDER_RADIUS,
  },
  text: {
    flex: 1,
    gap: 4,
  },
  name: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
  },
  condition: {
    fontSize: 12,
    lineHeight: 17,
  },
  hint: {
    fontStyle: "italic",
  },
});
