// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { pointAt, WindingPath, WindingPathShape } from "@/utils/achievements/winding-path";
import { useEffect } from "react";
import { StyleSheet } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";
import { OwnTrailColors } from "./own-trail-colors";

const PULSE_MS = 1600;
const STROKE_SHARE = 0.36;
// keep-comment: the dot with the outer half of its stroke, in radii
const OUTER_SHARE = 1 + STROKE_SHARE / 2;

interface Props {
  path: WindingPath;
  // keep-comment: the drawing the dot lies over
  shape: WindingPathShape;
  // keep-comment: where the dot stands, as a share of the path's length
  progress: SharedValue<number>;
  radius: number;
  colors: OwnTrailColors;
  pulse: boolean;
}

// keep-comment: a view over the drawing, since an SVG redraws all it holds for each frame in which one part moves
// keep-comment: see docs/notes/react-native-svg-redraws-the-whole-drawing-per-animated-frame.md
export default function WalkingDot({ path, shape, progress, radius, colors, pulse }: Props) {
  const beat = useSharedValue(0);
  const outer = radius * OUTER_SHARE;

  useEffect(() => {
    if (!pulse) return;
    beat.set(withRepeat(withTiming(1, { duration: PULSE_MS, easing: Easing.out(Easing.quad) }), -1, false));
    return () => cancelAnimation(beat);
  }, [beat, pulse]);

  // keep-comment: in per cent of the dot's own size, so it follows the drawing's scale without measuring it
  const place = useAnimatedStyle(() => {
    const point = pointAt(path, progress.get());
    return {
      transform: [
        { translateX: `${((point.x - outer) / (2 * outer)) * 100}%` },
        { translateY: `${((point.y - outer) / (2 * outer)) * 100}%` },
      ],
    };
  });

  const pulseStyle = useAnimatedStyle(() => ({
    opacity: 0.5 * (1 - beat.get()),
    transform: [{ scale: (1 + beat.get()) / OUTER_SHARE }],
  }));

  return (
    <Animated.View
      testID="own-trail-you"
      pointerEvents="none"
      style={[s.dot, { width: `${((2 * outer) / shape.width) * 100}%` }, place]}
    >
      {pulse && (
        <Animated.View
          testID="own-trail-pulse"
          style={[StyleSheet.absoluteFill, s.pulse, { backgroundColor: colors.text }, pulseStyle]}
        />
      )}
      <Svg width="100%" height="100%" viewBox={`${-outer} ${-outer} ${2 * outer} ${2 * outer}`}>
        <Circle r={radius} fill={colors.text} stroke={colors.walked} strokeWidth={radius * STROKE_SHARE} />
      </Svg>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  dot: {
    position: "absolute",
    left: 0,
    top: 0,
    aspectRatio: 1,
  },
  pulse: {
    borderRadius: "50%",
  },
});
