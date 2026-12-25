// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { BORDER_RADIUS } from "@/constants/constants";
import { IncomingSharedHike } from "@/data/types";
import { Fontisto } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, View } from "react-native";
import { IconButton, Text, useTheme } from "react-native-paper";

interface Props {
  hike: IncomingSharedHike;
  onOpen: () => void;
  onAccept: () => void;
  onReject: () => void;
  disabled: boolean;
}

export default function IncomingHikeRow({ hike, onOpen, onAccept, onReject, disabled }: Props) {
  const theme = useTheme();
  const { t } = useTranslation();

  return (
    <Pressable
      accessibilityRole="button"
      style={({ pressed }) => [s.row, pressed && { opacity: 0.7 }]}
      onPress={onOpen}
    >
      <View style={[s.iconCircle, { backgroundColor: theme.colors.secondaryContainer }]}>
        <Fontisto name="map" size={15} color={theme.colors.secondary} />
      </View>
      <View style={s.texts}>
        <Text style={s.name} variant="bodyLarge" numberOfLines={1}>
          {hike.hikeName}
        </Text>
        <Text variant="bodySmall" style={{ color: theme.colors.secondary }}>
          {t("hike.sharedByLabel", { name: hike.sharedByName ?? t("hike.deletedUser") })}
        </Text>
      </View>
      <View style={s.actions}>
        <IconButton
          testID="incoming-hike-accept"
          hitSlop={16}
          accessibilityLabel={t("hike.accept")}
          icon="check-circle-outline"
          size={30}
          iconColor={theme.colors.primary}
          onPress={onAccept}
          disabled={disabled}
          style={s.actionButton}
        />
        <IconButton
          testID="incoming-hike-reject"
          hitSlop={16}
          accessibilityLabel={t("hike.reject")}
          icon="close-circle-outline"
          size={30}
          iconColor={theme.colors.error}
          onPress={onReject}
          disabled={disabled}
          style={s.actionButton}
        />
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 14,
  },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: BORDER_RADIUS,
    justifyContent: "center",
    alignItems: "center",
  },
  texts: {
    flex: 1,
  },
  name: {
    fontWeight: "600",
  },
  actions: {
    flexDirection: "row",
  },
  actionButton: {
    margin: 0,
  },
});
