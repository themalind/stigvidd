// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { BORDER_RADIUS } from "@/constants/constants";
import { StyleSheet } from "react-native";
import { ProgressBar as PaperProgressBar, useTheme } from "react-native-paper";

interface Props {
  // keep-comment: 0 to 1
  progress: number;
  color?: string;
  testID?: string;
}

export default function ProgressBar({ progress, color, testID }: Props) {
  const theme = useTheme();

  return (
    <PaperProgressBar
      testID={testID}
      progress={progress}
      color={color ?? theme.colors.primary}
      style={[s.bar, { backgroundColor: theme.colors.surfaceVariant }]}
    />
  );
}

const s = StyleSheet.create({
  bar: {
    height: 6,
    borderRadius: BORDER_RADIUS,
  },
});
