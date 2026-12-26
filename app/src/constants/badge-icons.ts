// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { MaterialCommunityIcons } from "@expo/vector-icons";

export const BADGE_CATEGORY_COLORS = {
  distance: "#c45c26",
  trails: "#134a5c",
  time: "#8a6418",
  holiday: "#a8322e",
  challenge: "#4e6b32",
  common: "#3c4648",
} as const;

// keep-comment: the lines and text on a category colour, in both themes
export const ON_BADGE_COLOR = "#ffffff";

export type BadgeCategory = keyof typeof BADGE_CATEGORY_COLORS;

const YELLOW = "#ffd166";
const MINT = "#9be0b5";
const SKY = "#9fd6ea";
const PEACH = "#ffb98a";
const PINK = "#f7b2c4";
const PALE = "#fff1b8";

export const BADGE_ACCENT_COLORS = [YELLOW, MINT, SKY, PEACH, PINK] as const;

export interface BadgeFill {
  d: string;
  color: string;
}

// keep-comment: paths are drawn on a 24 × 24 grid; the stroke is white and the fills sit under it
export interface SvgBadgeIcon {
  kind: "svg";
  stroke: string;
  fills: readonly BadgeFill[];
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

function svg(stroke: string, fills: readonly BadgeFill[] = []): SvgBadgeIcon {
  return { kind: "svg", stroke, fills };
}

function fill(d: string, color: string): BadgeFill {
  return { d, color };
}

const FOOTPRINTS =
  "M6 8.5c0-2.8 1.1-5 2.5-5S11 5.7 11 8.5 9.9 12 8.5 12 6 11.3 6 8.5zM13.5 11.5c0-2.8 1.1-5 2.5-5s2.5 2.2 2.5 5-1.1 3.5-2.5 3.5-2.5-.7-2.5-3.5z";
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

export const BADGE_ICONS = {
  "distance-total": {
    category: "distance",
    icon: svg(
      "M6 8.5c0-2.8 1.1-5 2.5-5S11 5.7 11 8.5 9.9 12 8.5 12 6 11.3 6 8.5zM6.6 14.5h3.8v1.6a1.9 1.9 0 0 1-3.8 0zM13.5 11.5c0-2.8 1.1-5 2.5-5s2.5 2.2 2.5 5-1.1 3.5-2.5 3.5-2.5-.7-2.5-3.5zM14.1 17.5h3.8v1.4a1.9 1.9 0 0 1-3.8 0z",
      [fill(FOOTPRINTS, YELLOW)],
    ),
  },
  "distance-journey": {
    category: "distance",
    icon: svg(
      "M2.5 21h19M4.5 21l5-10h5l5 10M9.5 11l1.5 2 1-1 1 1 1.5-2M10.5 7.5c-.8-1.4.2-3 1.6-2.9.4-1.3 2.3-1.5 3-.4 1.3-.2 2.2 1 1.7 2.2",
      [
        fill("M9.5 11h5l-1.5 2-1-1-1 1z", YELLOW),
        fill("M10.5 7.5c-.8-1.4.2-3 1.6-2.9.4-1.3 2.3-1.5 3-.4 1.3-.2 2.2 1 1.7 2.2z", PALE),
      ],
    ),
  },
  "distance-longest": {
    category: "distance",
    icon: svg("M3 12h18M6 9l-3 3 3 3M18 9l3 3-3 3M9 10v4M12 9v6M15 10v4", [fill("M7.5 10h9v4h-9z", YELLOW)]),
  },
  "hikes-count": {
    category: "distance",
    icon: svg("M7 9a5 5 0 0 1 10 0v11a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1zM10 4.5V4a2 2 0 0 1 4 0v.5M9.5 14h5v4h-5z", [
      fill("M9.5 14h5v4h-5z", YELLOW),
    ]),
  },
  "trails-distinct": {
    category: "trails",
    icon: svg(`M12 3v18M9 21h6${SIGN_TOP}${SIGN_BOTTOM}`, [fill(SIGN_TOP, MINT), fill(SIGN_BOTTOM, PEACH)]),
  },
  "trails-regular": {
    category: "trails",
    icon: svg("M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4v4h-4M12 12h.01", [
      fill("M9.5 12a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0z", MINT),
    ]),
  },
  "area-complete": {
    category: "trails",
    icon: svg("M3 20h18M6 20v-7l6-5 6 5v7M10 20v-4h4v4M12 3.5v1", [
      fill("M6 13l6-5 6 5v7H6z", MINT),
      fill("M10 20v-4h4v4z", PEACH),
    ]),
  },
  "areas-visited": {
    category: "trails",
    icon: svg(`${PIN}M9.5 10a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0`, [fill(PIN, PEACH)]),
  },
  "trail-seasons": {
    category: "trails",
    icon: svg(`M12 4.5a7.5 7.5 0 1 0 7.5 7.5${LEAF_CORNER}M14 8.5l-2 2`, [fill(LEAF_CORNER, MINT)]),
  },
  "time-morning": {
    category: "time",
    icon: svg("M3 19h18M7.5 19a4.5 4.5 0 0 1 9 0M12 4v4M10 6l2-2 2 2M4.6 11.6L6 13M19.4 11.6L18 13", [
      fill(HALF_SUN, YELLOW),
    ]),
  },
  "time-evening": {
    category: "time",
    icon: svg("M3 19h18M7.5 19a4.5 4.5 0 0 1 9 0M12 4v4M10 6l2 2 2-2M4.6 11.6L6 13M19.4 11.6L18 13", [
      fill(HALF_SUN, PEACH),
    ]),
  },
  "time-night": {
    category: "time",
    icon: svg(`${MOON}M17 3v3M15.5 4.5h3`, [fill(MOON, PALE)]),
  },
  weeks: {
    category: "time",
    icon: svg("M4 6h16v14H4zM4 10h16M8.5 3.5V7M15.5 3.5V7M9 15l2 2 4-4", [fill("M4 6h16v4H4z", PEACH)]),
  },
  "seasons-all": {
    category: "time",
    icon: svg("M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18zM12 3v18M3 12h18", [
      fill("M12 12V3a9 9 0 0 0-9 9z", SKY),
      fill("M12 12V3a9 9 0 0 1 9 9z", MINT),
      fill("M12 12h9a9 9 0 0 1-9 9z", YELLOW),
      fill("M12 12v9a9 9 0 0 1-9-9z", PEACH),
    ]),
  },
  "holiday-midsummer": {
    category: "holiday",
    icon: svg(`M12 3v18M9 21h6M6 7.5h12${POLE_LEFT_WREATH}${POLE_RIGHT_WREATH}`, [
      fill(POLE_LEFT_WREATH, MINT),
      fill(POLE_RIGHT_WREATH, PINK),
    ]),
  },
  "holiday-christmas": {
    category: "holiday",
    icon: svg(`${SPRUCE}M12 20v2`, [fill(SPRUCE, MINT), fill("M11 6.5a1 1 0 1 0 2 0 1 1 0 1 0-2 0z", YELLOW)]),
  },
  "holiday-newyear": {
    category: "holiday",
    icon: svg("M12 3v3M12 12v1M7 9h3M14 9h3M8.5 5.5L10 7M14 11l1.5 1.5M8.5 12.5L10 11M14 7l1.5-1.5M12 16v5", [
      fill("M10.5 9a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0z", YELLOW),
      fill("M5.5 9a1 1 0 1 0 2 0 1 1 0 1 0-2 0zM16.5 9a1 1 0 1 0 2 0 1 1 0 1 0-2 0z", PINK),
    ]),
  },
  oneshot: {
    category: "challenge",
    icon: svg(BOLT, [fill(BOLT, YELLOW)]),
  },
  "season-grid": {
    category: "challenge",
    icon: svg("M4 4h16v16H4zM12 4v16M4 12h16M14.5 6.5l3 3M17.5 6.5l-3 3", [
      fill("M12 4h8v8h-8z", SKY),
      fill("M4 12h8v8H4z", PEACH),
      fill("M4 4h8v8H4z", MINT),
      fill("M12 12h8v8h-8z", YELLOW),
    ]),
  },
  "glyph-winter": {
    category: "common",
    icon: svg("M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9M10 4.5l2 1.5 2-1.5M10 19.5l2-1.5 2 1.5", [
      fill("M9.5 12a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0z", SKY),
    ]),
  },
  "glyph-spring": {
    category: "common",
    icon: svg(`M12 21v-8${SPROUT_LEAVES}M8 21h8`, [fill(SPROUT_LEAVES, MINT)]),
  },
  "glyph-summer": {
    category: "common",
    icon: svg(
      `${SUN_DISC}M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4`,
      [fill(SUN_DISC, YELLOW)],
    ),
  },
  "glyph-autumn": {
    category: "common",
    icon: svg("M5 19c0-8.5 5-14 15-14 0 10-5.5 15-14 15M5 19l9-9", [fill(AUTUMN_LEAF, PEACH)]),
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
    icon: svg("M4 18h16M4 18L3 8l5 4 4-6 4 6 5-4-1 10", [fill(CROWN, YELLOW)]),
  },
} as const satisfies Record<string, BadgeIconEntry>;

export type BadgeIconKey = keyof typeof BADGE_ICONS;

// keep-comment: the server can send a badge newer than the app, which the app hides
export function isBadgeIconKey(key: string): key is BadgeIconKey {
  return Object.hasOwn(BADGE_ICONS, key);
}
