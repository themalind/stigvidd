// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { BORDER_RADIUS, SLIM_BUTTON_HEIGHT } from "@/constants/constants";
import { ComponentProps } from "react";
import { StyleSheet } from "react-native";
import { Button } from "react-native-paper";

interface Props extends ComponentProps<typeof Button> {
  // keep-comment: the lower height, for a small button in a card or a row
  slim?: boolean;
}

export default function AppButton({ slim = false, style, contentStyle, labelStyle, ...props }: Props) {
  return (
    <Button
      {...props}
      style={[s.button, style]}
      contentStyle={[slim && s.slimContent, contentStyle]}
      labelStyle={[slim && s.slimLabel, labelStyle]}
    />
  );
}

const s = StyleSheet.create({
  button: {
    borderRadius: BORDER_RADIUS,
  },
  slimContent: {
    height: SLIM_BUTTON_HEIGHT,
  },
  slimLabel: {
    marginVertical: 0,
  },
});
