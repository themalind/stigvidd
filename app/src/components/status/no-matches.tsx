// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { StyleSheet, View } from "react-native";
import { Text, useTheme } from "react-native-paper";

interface Props {
  title: string;
  hint: string;
  testID?: string;
}

// For a search or filter that matches nothing; a list with nothing saved uses EmptyStateCard.
export default function NoMatches({ title, hint, testID }: Props) {
  const theme = useTheme();

  return (
    <View testID={testID} style={s.container}>
      <Text style={[s.title, { color: theme.colors.onBackground }]}>{title}</Text>
      <Text style={[s.hint, { color: theme.colors.onSurfaceVariant }]}>{hint}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  container: {
    alignItems: "center",
    gap: 6,
    paddingVertical: 24,
  },
  title: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    textAlign: "center",
  },
  hint: {
    fontSize: 14,
    textAlign: "center",
  },
});
