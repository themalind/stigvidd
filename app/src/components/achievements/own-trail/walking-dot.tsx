// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { pointAt, WindingPath } from "@/utils/achievements/winding-path";
import { useEffect } from "react";
import { Circle } from "react-native-svg";
import Animated, {
  cancelAnimation,
  Easing,
  SharedValue,
  useAnimatedProps,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { OwnTrailColors } from "./own-trail-colors";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const PULSE_MS = 1600;

interface Props {
  path: WindingPath;
  // keep-comment: where the dot stands, as a share of the path's length
  progress: SharedValue<number>;
  radius: number;
  colors: OwnTrailColors;
  pulse: boolean;
}

export default function WalkingDot({ path, progress, radius, colors, pulse }: Props) {
  const beat = useSharedValue(0);

  useEffect(() => {
    if (!pulse) return;
    beat.value = withRepeat(withTiming(1, { duration: PULSE_MS, easing: Easing.out(Easing.quad) }), -1, false);
    return () => cancelAnimation(beat);
  }, [beat, pulse]);

  const dotProps = useAnimatedProps(() => {
    const point = pointAt(path, progress.value);
    return { cx: point.x, cy: point.y };
  });

  const pulseProps = useAnimatedProps(() => {
    const point = pointAt(path, progress.value);
    return { cx: point.x, cy: point.y, r: radius * (1 + beat.value), opacity: 0.5 * (1 - beat.value) };
  });

  return (
    <>
      {pulse && <AnimatedCircle animatedProps={pulseProps} fill={colors.text} />}
      <AnimatedCircle
        testID="own-trail-you"
        animatedProps={dotProps}
        r={radius}
        fill={colors.text}
        stroke={colors.walked}
        strokeWidth={radius * 0.36}
      />
    </>
  );
}
