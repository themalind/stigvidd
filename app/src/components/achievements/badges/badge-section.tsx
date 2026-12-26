// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Text, useTheme } from "react-native-paper";

interface Props {
  title: string;
  // keep-comment: at the end of the heading row, e.g. how many are found
  note?: string;
  children: ReactNode;
  testID: string;
}

// keep-comment: a heading and its badges, straight on the page background
export default function BadgeSection({ title, note, children, testID }: Props) {
  const theme = useTheme();

  return (
    <View testID={testID} style={s.section}>
      <View style={s.header}>
        <Text accessibilityRole="header" style={s.title}>
          {title}
        </Text>
        {note && <Text style={[s.note, { color: theme.colors.onSurfaceVariant }]}>{note}</Text>}
      </View>
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  section: {
    gap: 12,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    gap: 12,
  },
  title: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 16,
  },
  note: {
    fontSize: 13,
  },
});
