// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import CountBadge from "@/components/display/count-badge";
import { BORDER_RADIUS } from "@/constants/constants";
import { guardedNavigate } from "@/utils/navigation";
import { MaterialIcons } from "@expo/vector-icons";
import { Href, router } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { Text, useTheme } from "react-native-paper";

interface MenuItemProps {
  text: string;
  route: Href;
  icon?: React.ReactNode;
  badge?: number;
  // The current choice, shown before the chevron.
  value?: string;
  testID?: string;
}

const handlePress = (route: Href) => {
  guardedNavigate(() => router.navigate(route));
};

export default function ProfileMenuItem({ text, route, icon, badge, value, testID }: MenuItemProps) {
  const theme = useTheme();
  return (
    <Pressable testID={testID} accessibilityRole="button" onPress={() => handlePress(route)}>
      <View style={[s.containerView, { backgroundColor: theme.colors.surface }]}>
        <View testID="menu-item-label-group" style={s.userInfo}>
          {icon}
          <Text style={s.choiceText}>{text}</Text>
        </View>
        <View testID="menu-item-actions" style={s.right}>
          {!!value && <Text style={{ color: theme.colors.onSurfaceVariant }}>{value}</Text>}
          <CountBadge count={badge} centered />
          <MaterialIcons name="chevron-right" size={24} color={theme.colors.outline} />
        </View>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  containerView: {
    padding: 15,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: BORDER_RADIUS,
    justifyContent: "space-between",
    gap: 8,
  },
  userInfo: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 20,
  },
  right: {
    flexShrink: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  choiceText: {
    flexShrink: 1,
    fontFamily: "Inter_600SemiBold",
    fontSize: 14,
  },
});
