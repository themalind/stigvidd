// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { BADGE_CATEGORY_COLORS, BADGE_ICONS, BadgeIconDefinition, BadgeIconKey } from "@/constants/badge-icons";
import { BORDER_RADIUS } from "@/constants/constants";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { StyleSheet, View } from "react-native";
import { useTheme } from "react-native-paper";
import Svg, { Path } from "react-native-svg";

export type BadgeIconSize = 32 | 64 | 96;
export type BadgeIconState = "unlocked" | "locked" | "secret";

// keep-comment: glyph side in px and stroke width in the 24-unit grid, tuned per size so the line reads alike
const SIZES: Record<BadgeIconSize, { glyph: number; stroke: number }> = {
  32: { glyph: 20, stroke: 2.2 },
  64: { glyph: 36, stroke: 1.6 },
  96: { glyph: 54, stroke: 1.4 },
};

const FILL_OPACITY = 0.35;

interface TileProps {
  icon: BadgeIconDefinition;
  tileColor: string;
  strokeColor: string;
  withFills: boolean;
  size: BadgeIconSize;
  label: string;
}

export function BadgeTile({ icon, tileColor, strokeColor, withFills, size, label }: TileProps) {
  const { glyph, stroke } = SIZES[size];

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
      style={[s.tile, { width: size, height: size, backgroundColor: tileColor }]}
    >
      {icon.kind === "mdi" ? (
        <MaterialCommunityIcons name={icon.name} size={glyph} color={strokeColor} />
      ) : (
        <Svg width={glyph} height={glyph} viewBox="0 0 24 24">
          {withFills && icon.fills.map((d) => <Path key={d} d={d} fill={strokeColor} fillOpacity={FILL_OPACITY} />)}
          <Path
            d={icon.stroke}
            fill="none"
            stroke={strokeColor}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      )}
    </View>
  );
}

interface Props {
  iconKey: BadgeIconKey;
  label: string;
  size?: BadgeIconSize;
  state?: BadgeIconState;
}

export default function BadgeIcon({ iconKey, label, size = 64, state = "unlocked" }: Props) {
  const theme = useTheme();

  if (state === "unlocked") {
    const entry = BADGE_ICONS[iconKey];
    const { tile, line } = BADGE_CATEGORY_COLORS[entry.category];
    return (
      <BadgeTile
        icon={entry.icon}
        tileColor={theme.colors[tile]}
        strokeColor={theme.colors[line]}
        withFills
        size={size}
        label={label}
      />
    );
  }

  const icon = state === "secret" ? BADGE_ICONS["state-secret"].icon : BADGE_ICONS[iconKey].icon;
  return (
    <BadgeTile
      icon={icon}
      tileColor={theme.colors.surfaceVariant}
      strokeColor={theme.colors.onSurfaceVariant}
      withFills={false}
      size={size}
      label={label}
    />
  );
}

const s = StyleSheet.create({
  tile: {
    borderRadius: BORDER_RADIUS,
    alignItems: "center",
    justifyContent: "center",
  },
});
