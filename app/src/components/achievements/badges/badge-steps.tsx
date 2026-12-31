// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { DialogListItem } from "@/components/dialog/dialog-section";
import { useBadgeSteps } from "@/hooks/achievements/useBadgeSteps";
import { Badge } from "@/utils/achievements/badges";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";

// keep-comment: the named parts of a badge: those done with a tick, those left greyed out; nothing for a badge without any
export default function BadgeSteps({ badge }: { badge: Badge }) {
  const { colors } = useTheme();
  const steps = useBadgeSteps(badge);
  if (steps.length === 0) return null;
  // keep-comment: the empty glyph keeps the names in line with those behind a tick
  const leftIcon = steps.some((step) => step.done) ? "blank" : undefined;

  return (
    <View testID="badge-steps" style={s.steps}>
      {steps.map(({ key, name, done, label }) => (
        <View key={key} accessible accessibilityLabel={label}>
          <DialogListItem icon={done ? "check" : leftIcon} color={colors.primary} text={name} muted={!done} />
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  steps: {
    gap: 6,
  },
});
