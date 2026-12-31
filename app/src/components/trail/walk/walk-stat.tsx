// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { StyleSheet, View } from "react-native";
import { Text, useTheme } from "react-native-paper";

interface Props {
  label: string;
  value: string;
  // keep-comment: large and centred, for the end of the walk
  large?: boolean;
}

// keep-comment: one figure of a trail walk over its label; figures in a row share its width
export default function WalkStat({ label, value, large = false }: Props) {
  const theme = useTheme();
  return (
    <View style={[s.stat, large && s.centred]}>
      <Text style={[s.value, large && s.largeValue]}>{value}</Text>
      <Text style={[s.label, { color: theme.colors.onSurfaceVariant }]}>{label}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  stat: {
    flex: 1,
  },
  centred: {
    alignItems: "center",
  },
  value: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 15,
  },
  largeValue: {
    fontSize: 20,
    lineHeight: 26,
  },
  label: {
    fontSize: 12,
  },
});
