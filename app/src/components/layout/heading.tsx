// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { ReactNode } from "react";
import { StyleProp, StyleSheet, TextStyle } from "react-native";
import { Text } from "react-native-paper";

type Props = {
  children: ReactNode;
  // For the room around it, its alignment, and its colour on a coloured background.
  style?: StyleProp<TextStyle>;
  // For the title of a celebration.
  large?: boolean;
};

// The heading of a page, a panel or a group of rows, which a screen reader can jump to.
export default function Heading({ children, style, large = false }: Props) {
  return (
    <Text accessibilityRole="header" style={[s.heading, large && s.large, style]}>
      {children}
    </Text>
  );
}

const s = StyleSheet.create({
  heading: {
    fontFamily: "Inter_600SemiBold",
    fontSize: 16,
  },
  large: {
    fontSize: 24,
    lineHeight: 30,
  },
});

// For ScreenHeader, whose title needs React Native's own Text.
export const headingStyle = s.heading;
