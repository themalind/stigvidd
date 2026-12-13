// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { BORDER_RADIUS } from "@/constants/constants";
import { TrailLink } from "@/data/types";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { Linking, Pressable, StyleSheet, View } from "react-native";
import { Divider, Text, useTheme } from "react-native-paper";

interface Props {
  links: TrailLink[];
}
export default function LinkSection({ links }: Props) {
  const theme = useTheme();
  return (
    <View style={[s.container, { backgroundColor: theme.colors.surface }]}>
      {links.map((link, index) => (
        <View key={link.identifier}>
          {index > 0 && <Divider />}
          <Pressable accessibilityRole="link" style={s.linkContainer} onPress={() => Linking.openURL(link.link)}>
            <View
              style={[
                s.iconBox,
                { backgroundColor: theme.colors.surfaceVariant, borderColor: theme.colors.outlineVariant },
              ]}
            >
              <MaterialCommunityIcons name="link-variant" size={24} color={theme.colors.onSurfaceVariant} />
            </View>
            <Text style={s.propertyText}>{link.title}</Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  container: {
    padding: 10,
  },
  linkContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 15,
    paddingTop: 10,
    paddingBottom: 10,
  },
  propertyText: {
    flex: 1,
    fontWeight: 700,
  },
  iconBox: {
    borderWidth: 1,
    borderRadius: BORDER_RADIUS,
    padding: 8,
  },
});
