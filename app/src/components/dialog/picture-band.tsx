// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { StyleSheet, View, ViewProps } from "react-native";
import { useTheme } from "react-native-paper";

// keep-comment: the coloured band behind the picture at the top of a celebration
export default function PictureBand({ style, ...props }: ViewProps) {
  const { colors } = useTheme();
  return <View {...props} style={[s.band, { backgroundColor: colors.primaryContainer }, style]} />;
}

const s = StyleSheet.create({
  band: {
    alignItems: "center",
  },
});
