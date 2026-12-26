// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import BadgeIcon, { BadgeTile } from "@/components/achievements/badge-icon";
import { BADGE_CATEGORY_COLORS, BADGE_ICONS, BadgeIconKey } from "@/constants/badge-icons";
import { BORDER_RADIUS } from "@/constants/constants";
import { AppDarkTheme, AppDefaultTheme } from "@/constants/theme";
import { getAllByType, getByType, queryAllByType } from "@/test/composites";
import { renderWithProviders } from "@/test/render";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { Path } from "react-native-svg";

const KEYS = Object.keys(BADGE_ICONS) as BadgeIconKey[];

function tileStyle(label: string) {
  return StyleSheet.flatten(screen.getByLabelText(label).props.style);
}

function strokePath() {
  const paths = getAllByType(Path);
  const stroke = paths.at(-1);
  if (!stroke) throw new Error("expected a stroke path");
  return stroke;
}

function fillPaths() {
  return getAllByType(Path).slice(0, -1);
}

describe("BadgeIcon", () => {
  it("has the 26 v1 icons", () => {
    expect(KEYS).toHaveLength(26);
  });

  describe.each(KEYS)("%s", (key) => {
    const entry = BADGE_ICONS[key];
    const { tile, line } = BADGE_CATEGORY_COLORS[entry.category];

    it.each([
      { size: 32, theme: AppDefaultTheme },
      { size: 64, theme: AppDarkTheme },
    ] as const)("draws the icon in the theme's colours at $size px", async ({ size, theme }) => {
      await renderWithProviders(<BadgeIcon iconKey={key} label={key} size={size} />, { theme });

      expect(tileStyle(key)).toMatchObject({
        width: size,
        height: size,
        borderRadius: BORDER_RADIUS,
        backgroundColor: theme.colors[tile],
      });
      expect(strokePath().props).toMatchObject({ d: entry.icon.stroke, stroke: theme.colors[line], fill: "none" });
      expect(fillPaths().map((part) => [part.props.d, part.props.fill])).toEqual(
        entry.icon.fills.map((d) => [d, theme.colors[line]]),
      );
    });

    it("draws the outline alone, in grey, when locked", async () => {
      await renderWithProviders(<BadgeIcon iconKey={key} label={key} state="locked" />);

      expect(tileStyle(key).backgroundColor).toBe(AppDefaultTheme.colors.surfaceVariant);
      expect(strokePath().props).toMatchObject({
        d: entry.icon.stroke,
        stroke: AppDefaultTheme.colors.onSurfaceVariant,
      });
      expect(fillPaths()).toHaveLength(0);
    });

    it("shows the secret glyph instead of the icon when secret", async () => {
      await renderWithProviders(<BadgeIcon iconKey={key} label={key} state="secret" />);

      expect(strokePath().props.d).toBe(BADGE_ICONS["state-secret"].icon.stroke);
      expect(fillPaths()).toHaveLength(0);
    });
  });

  it("takes the locked colours from the dark theme", async () => {
    await renderWithProviders(<BadgeIcon iconKey="oneshot" label="oneshot" state="locked" />, { theme: AppDarkTheme });

    expect(tileStyle("oneshot").backgroundColor).toBe(AppDarkTheme.colors.surfaceVariant);
    expect(strokePath().props.stroke).toBe(AppDarkTheme.colors.onSurfaceVariant);
  });

  it("is 96 px when asked for the popup size", async () => {
    await renderWithProviders(<BadgeIcon iconKey="oneshot" label="oneshot" size={96} />);

    expect(tileStyle("oneshot")).toMatchObject({ width: 96, height: 96 });
  });

  it("defaults to 64 px, unlocked", async () => {
    await renderWithProviders(<BadgeIcon iconKey="weeks" label="weeks" />);

    expect(tileStyle("weeks")).toMatchObject({ width: 64, backgroundColor: AppDefaultTheme.colors.tertiary });
  });
});

describe("BadgeTile", () => {
  it("draws a Material Community icon when the definition names one", async () => {
    await renderWithProviders(
      <BadgeTile
        icon={{ kind: "mdi", name: "shoe-print" }}
        tileColor="#123456"
        strokeColor="#ffffff"
        withFills
        size={32}
        label="fallback"
      />,
    );

    expect(getByType(MaterialCommunityIcons).props).toMatchObject({ name: "shoe-print", size: 20, color: "#ffffff" });
    expect(queryAllByType(Path)).toHaveLength(0);
  });
});
