// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { MD3Theme } from "react-native-paper";

export interface OwnTrailColors {
  background: string;
  text: string;
  muted: string;
  band: string;
  walked: string;
  // keep-comment: the text on a reached milestone, which is filled with the walked colour
  onWalked: string;
  ahead: string;
  scenery: string;
  snow: string;
}

// keep-comment: light sits on the primary colour, dark on the surface with the primary as its accent, as in the mockup
export function ownTrailColors(theme: MD3Theme): OwnTrailColors {
  return theme.dark
    ? {
        background: theme.colors.surface,
        text: theme.colors.onSurface,
        muted: theme.colors.onSurfaceVariant,
        band: "hsl(0, 0%, 17%)",
        walked: theme.colors.primary,
        onWalked: theme.colors.onPrimary,
        ahead: "hsl(0, 0%, 35%)",
        scenery: "hsl(0, 0%, 16%)",
        snow: "hsl(0, 0%, 35%)",
      }
    : {
        background: theme.colors.primary,
        text: theme.colors.onPrimary,
        muted: theme.colors.primaryContainer,
        band: "hsl(195, 47%, 34%)",
        walked: theme.colors.tertiary,
        onWalked: theme.colors.onTertiary,
        ahead: "hsl(195, 35%, 75%)",
        scenery: "hsl(195, 47%, 34%)",
        snow: "hsl(195, 35%, 75%)",
      };
}
