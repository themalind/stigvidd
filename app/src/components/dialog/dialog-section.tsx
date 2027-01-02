// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import Tag from "@/components/display/tag";
import { BORDER_RADIUS } from "@/constants/constants";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Icon, Text, useTheme } from "react-native-paper";

const LIST_ICON_SIZE = 18;

interface SectionProps {
  heading: string;
  text?: string;
  example?: string;
  icon?: ReactNode;
  badge?: string;
  tone?: "default" | "danger";
  selected?: boolean;
  children?: ReactNode;
  testID?: string;
}

export default function DialogSection({
  heading,
  text,
  example,
  icon,
  badge,
  tone = "default",
  selected = false,
  children,
  testID,
}: SectionProps) {
  const theme = useTheme();
  const danger = tone === "danger";
  // keep-comment: the dark theme's level1 is darker than its surface, so the card would vanish
  const cardColor = theme.dark ? theme.colors.elevation.level3 : theme.colors.elevation.level1;
  const backgroundColor = danger ? theme.colors.errorContainer : selected ? theme.colors.surfaceVariant : cardColor;
  const headingColor = danger ? theme.colors.onErrorContainer : theme.colors.primary;
  const textColor = danger ? theme.colors.onErrorContainer : theme.colors.onSurface;

  return (
    <View
      testID={testID}
      style={[s.card, { backgroundColor, borderColor: selected ? theme.colors.primary : "transparent" }]}
    >
      <View style={s.headingRow}>
        {icon}
        <Text style={[s.heading, { color: headingColor }]}>{heading}</Text>
        {badge && (
          <View style={s.badge}>
            <Tag testID={testID ? `${testID}-badge` : undefined} label={badge} />
          </View>
        )}
      </View>
      {text && <Text style={[s.text, { color: textColor }]}>{text}</Text>}
      {example && <Text style={[s.example, { color: theme.colors.onSurfaceVariant }]}>{example}</Text>}
      {children}
    </View>
  );
}

interface ListItemProps {
  // keep-comment: blank is named in the glyph map but missing in the font, so Android draws a stray character for it
  icon?: Exclude<keyof typeof MaterialCommunityIcons.glyphMap, "blank">;
  // keep-comment: without an icon, keeps the text in line with the items that have one
  indented?: boolean;
  color: string;
  text: string;
  // keep-comment: at the end of the row, such as a length
  detail?: string;
  // keep-comment: greyed out, for something not done yet
  muted?: boolean;
  // keep-comment: an arrow at the end, for an item that opens a page
  opens?: boolean;
}

export function DialogListItem({
  icon,
  indented = false,
  color,
  text,
  detail,
  muted = false,
  opens = false,
}: ListItemProps) {
  const theme = useTheme();

  return (
    <View style={s.listItem}>
      {icon && <Icon source={icon} size={LIST_ICON_SIZE} color={color} />}
      {!icon && indented && <View testID="list-item-indent" style={s.indent} />}
      <Text
        style={[
          s.text,
          s.listText,
          { color: muted ? theme.colors.onSurfaceVariant : theme.colors.onSurface },
          muted && s.muted,
        ]}
      >
        {text}
      </Text>
      {detail && <Text style={[s.text, { color: theme.colors.onSurfaceVariant }]}>{detail}</Text>}
      {opens && <Icon source="chevron-right" size={20} color={theme.colors.onSurfaceVariant} />}
    </View>
  );
}

export function DialogText({ children }: { children: string }) {
  const theme = useTheme();

  return <Text style={[s.body, { color: theme.colors.onSurfaceVariant }]}>{children}</Text>;
}

const s = StyleSheet.create({
  card: {
    borderRadius: BORDER_RADIUS,
    borderWidth: 1.5,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 4,
  },
  headingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 2,
  },
  heading: {
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.6,
    flexShrink: 1,
  },
  badge: {
    marginLeft: "auto",
  },
  text: {
    fontSize: 13,
    lineHeight: 20,
  },
  example: {
    fontSize: 12,
    lineHeight: 18,
    fontStyle: "italic",
  },
  listItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },
  indent: {
    width: LIST_ICON_SIZE,
  },
  listText: {
    flex: 1,
  },
  muted: {
    opacity: 0.8,
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
  },
});
