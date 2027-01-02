// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { MaterialCommunityIcons } from "@expo/vector-icons";

// keep-comment: the theme colours of an unlocked badge's tile, and of the lines on it
export const BADGE_CATEGORY_COLORS = {
  distance: { tile: "primary", line: "onPrimary" },
  trails: { tile: "secondary", line: "onSecondary" },
  time: { tile: "tertiary", line: "onTertiary" },
  holiday: { tile: "tertiary", line: "onTertiary" },
  challenge: { tile: "secondary", line: "onSecondary" },
  common: { tile: "secondary", line: "onSecondary" },
} as const;

export type BadgeCategory = keyof typeof BADGE_CATEGORY_COLORS;

// keep-comment: paths are drawn on a 24 × 24 grid; the fills sit under the stroke, in a lighter tone of its colour
export interface SvgBadgeIcon {
  kind: "svg";
  stroke: string;
  fills: readonly string[];
}

export interface MdiBadgeIcon {
  kind: "mdi";
  name: keyof typeof MaterialCommunityIcons.glyphMap;
}

export type BadgeIconDefinition = SvgBadgeIcon | MdiBadgeIcon;

interface BadgeIconEntry {
  category: BadgeCategory;
  icon: BadgeIconDefinition;
}

function svg(stroke: string, fills: readonly string[] = []): SvgBadgeIcon {
  return { kind: "svg", stroke, fills };
}

const FOOTPRINTS =
  "M6 8.5c0-2.8 1.1-5 2.5-5S11 5.7 11 8.5 9.9 12 8.5 12 6 11.3 6 8.5zM13.5 11.5c0-2.8 1.1-5 2.5-5s2.5 2.2 2.5 5-1.1 3.5-2.5 3.5-2.5-.7-2.5-3.5z";
const CLOUD = "M9.3 8a1.7 1.7 0 0 1 .3-3.4 2.6 2.6 0 0 1 4.8 0 1.7 1.7 0 0 1 .3 3.4z";
const SIGN_TOP = "M6 5.5h10l2.5 2.5-2.5 2.5H6z";
const SIGN_BOTTOM = "M18 12.5H8L5.5 15 8 17.5h10z";
const PIN = "M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z";
const LEAF_CORNER = "M20 3.5c-3.5 0-6 1.5-6 5 3.5 0 6-1.5 6-5z";
const HALF_SUN = "M7.5 19a4.5 4.5 0 0 1 9 0z";
const MOON = "M19 14.5A7.5 7.5 0 1 1 9.5 5a6 6 0 0 0 9.5 9.5z";
const POLE_LEFT_WREATH = "M7 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5z";
const POLE_RIGHT_WREATH = "M17 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5z";
const SPRUCE = "M12 3l5 6.5h-2.5L19 15h-3l4 5H4l4-5H5l4.5-5.5H7z";
const BOLT = "M13 2.5L4.5 13.5H11l-1 8 8.5-11H12z";
const SPROUT_LEAVES = "M12 13c0-4 2.5-7 7-7 0 4.5-2.5 7-7 7zM12 15c0-3-2-5.5-6-5.5 0 3.5 2 5.5 6 5.5z";
const SUN_DISC = "M12 8a4 4 0 1 0 0 8 4 4 0 1 0 0-8z";
const AUTUMN_LEAF = "M5 19c0-8.5 5-14 15-14 0 10-5.5 15-14 15z";
const CROWN = "M4 18L3 8l5 4 4-6 4 6 5-4-1 10z";
const HOUSE = "M5 20v-9l7-6 7 6v9z";
const LEFT_SOLE = "M5.5 7c0-2.3.9-4 2-4s2 1.7 2 4-.9 2.8-2 2.8-2-.5-2-2.8z";
const RIGHT_SOLE = "M14.5 12c0-2.3.9-4 2-4s2 1.7 2 4-.9 2.8-2 2.8-2-.5-2-2.8z";
const NEAR_HEAD = "M8.5 4a2.75 2.75 0 1 0 0 5.5 2.75 2.75 0 1 0 0-5.5z";
const FAR_HEAD = "M16.5 6.5a2.25 2.25 0 1 0 0 4.5 2.25 2.25 0 1 0 0-4.5z";
const SMALL_SPRUCE = "M7 4l4 6H9l3 5H2l3-5H3z";
const SINGLE_SIGN = "M5 5h11l3 3-3 3H5z";
const STAR = "M12 3l1.8 3.9 4.2.5-3.1 2.9.8 4.2-3.7-2.1-3.7 2.1.8-4.2L6 7.4l4.2-.5z";
const SMALL_PIN = "M12 15s-4.5-3.8-4.5-7.5a4.5 4.5 0 0 1 9 0c0 3.7-4.5 7.5-4.5 7.5z";

export const BADGE_ICONS = {
  "distance-total": {
    category: "distance",
    icon: svg(
      "M6 8.5c0-2.8 1.1-5 2.5-5S11 5.7 11 8.5 9.9 12 8.5 12 6 11.3 6 8.5zM6.6 14.5h3.8v1.6a1.9 1.9 0 0 1-3.8 0zM13.5 11.5c0-2.8 1.1-5 2.5-5s2.5 2.2 2.5 5-1.1 3.5-2.5 3.5-2.5-.7-2.5-3.5zM14.1 17.5h3.8v1.4a1.9 1.9 0 0 1-3.8 0z",
      [FOOTPRINTS],
    ),
  },
  "distance-journey": {
    category: "distance",
    icon: svg(`M2.5 21h19M4.5 21l5-10h5l5 10M9.5 11l1.5 2 1-1 1 1 1.5-2${CLOUD}`, ["M9.5 11h5l-1.5 2-1-1-1 1z", CLOUD]),
  },
  "distance-longest": {
    category: "distance",
    icon: svg("M3 12h18M6 9l-3 3 3 3M18 9l3 3-3 3M9 10v4M12 9v6M15 10v4", ["M7.5 10h9v4h-9z"]),
  },
  "hikes-count": {
    category: "distance",
    icon: svg("M7 9a5 5 0 0 1 10 0v11a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1zM10 4.5V4a2 2 0 0 1 4 0v.5M9.5 14h5v4h-5z", [
      "M9.5 14h5v4h-5z",
    ]),
  },
  "trails-distinct": {
    category: "trails",
    icon: svg(`M12 3v18M9 21h6${SIGN_TOP}${SIGN_BOTTOM}`, [SIGN_TOP, SIGN_BOTTOM]),
  },
  "trails-regular": {
    category: "trails",
    icon: svg("M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4v4h-4M12 12h.01", ["M9.5 12a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0z"]),
  },
  "walks-done": {
    category: "trails",
    icon: svg(`${HOUSE}M12 17.5l-2.7-2.6a1.7 1.7 0 0 1 2.7-2 1.7 1.7 0 0 1 2.7 2z`, [HOUSE]),
  },
  "walks-shared": {
    category: "trails",
    icon: svg(
      `${LEFT_SOLE}${RIGHT_SOLE}M5.8 12.3h3.4v1.2a1.7 1.7 0 0 1-3.4 0zM14.8 17.3h3.4v1.2a1.7 1.7 0 0 1-3.4 0z`,
      [LEFT_SOLE, RIGHT_SOLE],
    ),
  },
  "walks-authors": {
    category: "trails",
    icon: svg(`${NEAR_HEAD}${FAR_HEAD}M3.5 19c0-3.5 2-6 5-6s5 2.5 5 6M15.5 13.6c3-.6 5 1.6 5 4.9`, [
      NEAR_HEAD,
      FAR_HEAD,
    ]),
  },
  "walks-firstwalker": {
    category: "trails",
    icon: svg(`${SMALL_SPRUCE}M7 15v3M13 21c0-4 6-3.5 6-7.5 0-2.5-3-2.5-3-5 0-1.5 1.5-2.5 3-3`, [SMALL_SPRUCE]),
  },
  "walks-published": {
    category: "trails",
    icon: svg(`${SINGLE_SIGN}M10 3v2M10 11v10M7 21h6`, [SINGLE_SIGN]),
  },
  "walks-walkedbyothers": {
    category: "trails",
    icon: svg(`${STAR}M4 21c3-4 6 0 8-2.5s5 .5 8-2.5`, [STAR]),
  },
  "walks-local": {
    category: "trails",
    icon: svg(`${SMALL_PIN}M12 7.5h.01M6.5 15.5C4.3 16 3 16.9 3 18c0 1.9 4 3 9 3s9-1.1 9-3c0-1.1-1.3-2-3.5-2.5`, [
      SMALL_PIN,
    ]),
  },
  "area-complete": {
    category: "trails",
    icon: svg("M3 20h18M6 20v-7l6-5 6 5v7M10 20v-4h4v4M12 3.5v1", ["M6 13l6-5 6 5v7H6z"]),
  },
  "areas-visited": {
    category: "trails",
    icon: svg(`${PIN}M9.5 10a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0`, [PIN]),
  },
  "trail-seasons": {
    category: "trails",
    icon: svg(`M12 4.5a7.5 7.5 0 1 0 7.5 7.5${LEAF_CORNER}M14 8.5l-2 2`, [LEAF_CORNER]),
  },
  "time-morning": {
    category: "time",
    icon: svg("M3 19h18M7.5 19a4.5 4.5 0 0 1 9 0M12 4v4M10 6l2-2 2 2M4.6 11.6L6 13M19.4 11.6L18 13", [HALF_SUN]),
  },
  "time-evening": {
    category: "time",
    icon: svg("M3 19h18M7.5 19a4.5 4.5 0 0 1 9 0M12 4v4M10 6l2 2 2-2M4.6 11.6L6 13M19.4 11.6L18 13", [HALF_SUN]),
  },
  "time-night": {
    category: "time",
    icon: svg(`${MOON}M17 3v3M15.5 4.5h3`, [MOON]),
  },
  weeks: {
    category: "time",
    icon: svg("M4 6h16v14H4zM4 10h16M8.5 3.5V7M15.5 3.5V7M9 15l2 2 4-4", ["M4 6h16v4H4z"]),
  },
  "seasons-all": {
    category: "time",
    icon: svg("M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18zM12 3v18M3 12h18", [
      "M12 12V3a9 9 0 0 0-9 9z",
      "M12 12h9a9 9 0 0 1-9 9z",
    ]),
  },
  "holiday-midsummer": {
    category: "holiday",
    icon: svg(`M12 3v18M9 21h6M6 7.5h12${POLE_LEFT_WREATH}${POLE_RIGHT_WREATH}`, [POLE_LEFT_WREATH, POLE_RIGHT_WREATH]),
  },
  "holiday-christmas": {
    category: "holiday",
    icon: svg(`${SPRUCE}M12 20v2`, [SPRUCE]),
  },
  "holiday-newyear": {
    category: "holiday",
    icon: svg("M12 3v3M12 12v1M7 9h3M14 9h3M8.5 5.5L10 7M14 11l1.5 1.5M8.5 12.5L10 11M14 7l1.5-1.5M12 16v5", [
      "M10.5 9a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0z",
    ]),
  },
  oneshot: {
    category: "challenge",
    icon: svg(BOLT, [BOLT]),
  },
  "season-grid": {
    category: "challenge",
    icon: svg("M4 4h16v16H4zM12 4v16M4 12h16M14.5 6.5l3 3M17.5 6.5l-3 3", ["M4 4h8v8H4z", "M12 12h8v8h-8z"]),
  },
  "glyph-winter": {
    category: "common",
    icon: svg("M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M10 4.5l2 1.5 2-1.5M10 19.5l2-1.5 2 1.5", [
      "M9.5 12a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0z",
    ]),
  },
  "glyph-spring": {
    category: "common",
    icon: svg(`M12 21v-8${SPROUT_LEAVES}M8 21h8`, [SPROUT_LEAVES]),
  },
  "glyph-summer": {
    category: "common",
    icon: svg(
      `${SUN_DISC}M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4`,
      [SUN_DISC],
    ),
  },
  "glyph-autumn": {
    category: "common",
    icon: svg("M5 19c0-8.5 5-14 15-14 0 10-5.5 15-14 15M5 19l9-9", [AUTUMN_LEAF]),
  },
  "state-locked": {
    category: "common",
    icon: svg("M6 11h12v10H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3M12 15v2"),
  },
  "state-secret": {
    category: "common",
    icon: svg("M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.5v.4M12 16.5h.01"),
  },
  "state-complete": {
    category: "common",
    icon: svg("M4 18h16M4 18L3 8l5 4 4-6 4 6 5-4-1 10", [CROWN]),
  },
} as const satisfies Record<string, BadgeIconEntry>;

export type BadgeIconKey = keyof typeof BADGE_ICONS;

// keep-comment: the server can send a badge newer than the app, which the app hides
export function isBadgeIconKey(key: string): key is BadgeIconKey {
  return Object.hasOwn(BADGE_ICONS, key);
}
