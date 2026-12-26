// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { Scenery } from "@/utils/achievements/own-trail-layout";
import { Point } from "@/utils/achievements/winding-path";
import { G, Path } from "react-native-svg";
import { BACKDROP_OPACITY, OwnTrailColors } from "./own-trail-colors";

interface Props {
  scenery: Scenery;
  // keep-comment: the foot of the tree or mountain, already moved clear of the trail
  point: Point;
  colors: OwnTrailColors;
}

// keep-comment: two spruces for the forest, a snow-capped mountain from 500 km
export default function TrailScenery({ scenery, point, colors }: Props) {
  const { x, y } = point;

  if (scenery.kind === "mountain") {
    return (
      <G testID="scenery-mountain">
        <Path
          d={`M${x - 30} ${y} L${x} ${y - 40} L${x + 30} ${y} Z`}
          fill={colors.text}
          fillOpacity={BACKDROP_OPACITY}
        />
        <Path d={`M${x - 9} ${y - 28} L${x} ${y - 40} L${x + 9} ${y - 28} L${x + 3} ${y - 31} Z`} fill={colors.muted} />
      </G>
    );
  }

  return (
    <G testID="scenery-tree" fill={colors.text} opacity={BACKDROP_OPACITY}>
      <Path d={`M${x - 14} ${y} L${x - 4} ${y - 24} L${x + 6} ${y} Z`} />
      <Path d={`M${x + 2} ${y + 6} L${x + 10} ${y - 12} L${x + 18} ${y + 6} Z`} />
    </G>
  );
}
