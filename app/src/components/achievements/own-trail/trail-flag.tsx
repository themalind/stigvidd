// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { Point } from "@/utils/achievements/winding-path";
import { G, Line, Path } from "react-native-svg";
import { OwnTrailColors } from "./own-trail-colors";

const POLE = 28;
const CLOTH = 16;

interface Props {
  badgeKey: string;
  point: Point;
  colors: OwnTrailColors;
}

// keep-comment: a pennant standing on the trail where the badge was unlocked
export default function TrailFlag({ badgeKey, point, colors }: Props) {
  const { x, y } = point;
  const top = y - POLE;

  return (
    <G testID={`flag-${badgeKey}`}>
      <Line x1={x} y1={y} x2={x} y2={top} stroke={colors.text} strokeWidth={2} strokeLinecap="round" />
      <Path
        d={`M${x} ${top} L${x + CLOTH} ${top + 5} L${x} ${top + 10} Z`}
        fill={colors.walked}
        stroke={colors.text}
        strokeWidth={1}
        strokeLinejoin="round"
      />
    </G>
  );
}
