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
  // keep-comment: also the part of the trail not walked yet
  muted: string;
  walked: string;
  // keep-comment: the text on a reached milestone, which is filled with the walked colour
  onWalked: string;
}

// keep-comment: the trail's bed and the scenery are the text colour at this opacity
export const BACKDROP_OPACITY = 0.14;

// keep-comment: light sits on the primary colour, dark on the surface with the primary as its accent, as in the mockup
export function ownTrailColors({ dark, colors }: MD3Theme): OwnTrailColors {
  return dark
    ? {
        background: colors.surface,
        text: colors.onSurface,
        muted: colors.onSurfaceVariant,
        walked: colors.primary,
        onWalked: colors.onPrimary,
      }
    : {
        background: colors.primary,
        text: colors.onPrimary,
        muted: colors.primaryContainer,
        walked: colors.tertiary,
        onWalked: colors.onTertiary,
      };
}

// keep-comment: for the trail on a celebration's PictureBand
export function bandTrailColors({ colors }: MD3Theme): OwnTrailColors {
  return {
    background: colors.primaryContainer,
    text: colors.onPrimaryContainer,
    muted: colors.onPrimaryContainer,
    walked: colors.primary,
    onWalked: colors.onPrimary,
  };
}
