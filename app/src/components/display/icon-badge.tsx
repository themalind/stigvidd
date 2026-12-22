// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { BORDER_RADIUS } from "@/constants/constants";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";

interface Props {
  icon: keyof typeof MaterialCommunityIcons.glyphMap;
}

export default function IconBadge({ icon }: Props) {
  const theme = useTheme();

  return (
    <View style={[s.badge, { backgroundColor: theme.colors.primaryContainer }]}>
      <MaterialCommunityIcons name={icon} size={28} color={theme.colors.onPrimaryContainer} />
    </View>
  );
}

const s = StyleSheet.create({
  badge: {
    width: 52,
    height: 52,
    borderRadius: BORDER_RADIUS,
    alignItems: "center",
    justifyContent: "center",
  },
});
