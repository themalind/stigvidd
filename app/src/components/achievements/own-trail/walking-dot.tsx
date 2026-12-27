// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { pointAt, WindingPath } from "@/utils/achievements/winding-path";
import Animated, { SharedValue, useAnimatedProps } from "react-native-reanimated";
import { Circle } from "react-native-svg";
import { OwnTrailColors } from "./own-trail-colors";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

interface Props {
  path: WindingPath;
  // keep-comment: where the dot stands, as a share of the path's length
  progress: SharedValue<number>;
  radius: number;
  colors: OwnTrailColors;
}

// keep-comment: still unless it walks (docs/notes/react-native-svg-redraws-the-whole-drawing-per-animated-frame.md)
export default function WalkingDot({ path, progress, radius, colors }: Props) {
  const place = useAnimatedProps(() => {
    const point = pointAt(path, progress.get());
    return { cx: point.x, cy: point.y };
  });

  return (
    <AnimatedCircle
      testID="own-trail-you"
      animatedProps={place}
      r={radius}
      fill={colors.text}
      stroke={colors.walked}
      strokeWidth={radius * 0.36}
    />
  );
}
