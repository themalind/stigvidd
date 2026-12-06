// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { TrailStop } from "@/utils/achievements/own-trail-layout";
import { Point } from "@/utils/achievements/winding-path";
import { Circle, G } from "react-native-svg";
import Animated, { SharedValue, useAnimatedProps } from "react-native-reanimated";
import { OwnTrailColors } from "./own-trail-colors";
import TrailText from "./trail-text";

const AnimatedG = Animated.createAnimatedComponent(G);

// keep-comment: the long journey's post is a size larger than the km levels
const JOURNEY_SCALE = 1.25;

interface Props {
  stop: TrailStop;
  point: Point;
  radius: number;
  fontSize: number;
  progress: SharedValue<number>;
  // keep-comment: where the walk ends; the testID names the state the milestone is left in
  reached: boolean;
  colors: OwnTrailColors;
}

// keep-comment: a dashed post ahead, lit when the walking dot reaches it
export default function TrailMilestone({ stop, point, radius, fontSize, progress, reached, colors }: Props) {
  const r = stop.milestone.journey ? radius * JOURNEY_SCALE : radius;
  const label = String(stop.milestone.km);

  const litProps = useAnimatedProps(() => ({ opacity: progress.value >= stop.at ? 1 : 0 }));

  return (
    <G testID={`milestone-${label}-${reached ? "reached" : "ahead"}`}>
      <Circle
        cx={point.x}
        cy={point.y}
        r={r}
        fill={colors.background}
        stroke={colors.ahead}
        strokeWidth={2}
        strokeDasharray="4 4"
      />
      <TrailText point={point} fontSize={fontSize} color={colors.muted}>
        {label}
      </TrailText>
      <AnimatedG animatedProps={litProps}>
        <Circle cx={point.x} cy={point.y} r={r} fill={colors.walked} />
        <TrailText point={point} fontSize={fontSize} color={colors.onWalked}>
          {label}
        </TrailText>
      </AnimatedG>
    </G>
  );
}
