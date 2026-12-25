// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import IconBadge from "@/components/display/icon-badge";
import { BORDER_RADIUS } from "@/constants/constants";
import { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { Button, Text, useTheme } from "react-native-paper";

interface Props {
  icon: ComponentProps<typeof IconBadge>["icon"];
  title: string;
  body: string;
  action: { label: string; onPress: () => void; mode?: "contained" | "outlined" };
}

// The small sibling of EmptyStateCard, for a dialog or a section; it draws no background of its own.
export default function EmptyStateHint({ icon, title, body, action }: Props) {
  const theme = useTheme();

  return (
    <View testID="empty-state-hint" style={s.hint}>
      <IconBadge icon={icon} />
      <View style={s.text}>
        <Text accessibilityRole="header" style={s.title}>
          {title}
        </Text>
        <Text style={[s.body, { color: theme.colors.onSurfaceVariant }]}>{body}</Text>
      </View>
      <Button
        testID="empty-state-hint-action"
        mode={action.mode ?? "contained"}
        style={s.button}
        onPress={action.onPress}
      >
        {action.label}
      </Button>
    </View>
  );
}

const s = StyleSheet.create({
  hint: {
    alignItems: "center",
    gap: 14,
    paddingVertical: 16,
  },
  text: {
    gap: 6,
  },
  title: {
    fontSize: 16,
    lineHeight: 22,
    fontFamily: "Inter_600SemiBold",
    textAlign: "center",
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
  },
  button: {
    borderRadius: BORDER_RADIUS,
  },
});
