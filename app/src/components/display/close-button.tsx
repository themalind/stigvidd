// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { useTranslation } from "react-i18next";
import { Pressable, StyleProp, ViewStyle } from "react-native";
import { Icon, useTheme } from "react-native-paper";

interface Props {
  onPress: () => void;
  testID?: string;
  size?: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
}

// The cross that closes a modal or a panel.
export default function CloseButton({ onPress, testID = "close-button", size = 24, color, style }: Props) {
  const theme = useTheme();
  const { t } = useTranslation();

  return (
    <Pressable
      testID={testID}
      hitSlop={12}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t("common.close")}
      style={style}
    >
      <Icon source="close" size={size} color={color ?? theme.colors.onSurface} />
    </Pressable>
  );
}
