// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { BORDER_RADIUS } from "@/constants/constants";
import { Point } from "@/utils/achievements/winding-path";
import { G, Rect } from "react-native-svg";
import { OwnTrailColors } from "./own-trail-colors";
import TrailText from "./trail-text";

const WIDTH = 84;
const HEIGHT = 26;
const GAP = 16;

interface Props {
  point: Point;
  // keep-comment: the drawing's width, so the bubble turns to the left near the right edge
  width: number;
  colors: OwnTrailColors;
  text: string;
}

// keep-comment: "Du · 127,4" beside the walking dot
export default function YouBubble({ point, width, colors, text }: Props) {
  const left = point.x + GAP + WIDTH <= width ? point.x + GAP : point.x - GAP - WIDTH;

  return (
    <G testID="own-trail-you-label">
      <Rect
        transform={[{ translateX: left }, { translateY: point.y - HEIGHT / 2 }]}
        width={WIDTH}
        height={HEIGHT}
        rx={BORDER_RADIUS}
        fill={colors.text}
      />
      <TrailText point={{ x: left + WIDTH / 2, y: point.y }} fontSize={12} color={colors.background}>
        {text}
      </TrailText>
    </G>
  );
}
