// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { Point } from "@/utils/achievements/winding-path";
import { useEffect } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { MD3Theme, useTheme } from "react-native-paper";
import Animated, {
  Easing,
  SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

const FALL_MS = 2800;
const PIECES = { small: 18, big: 44 };
// keep-comment: shares of the screen's height: how hard the burst rises and falls
const RISE = 0.5;
const FALL = 1.3;
const FADE_FROM = 0.8;

export type ConfettiSize = keyof typeof PIECES;

// keep-comment: the theme's light tones, since it falls over the dark scrim behind a dialog
function confettiColors({ dark, colors }: MD3Theme): string[] {
  return dark
    ? [colors.primary, colors.tertiary, colors.secondary, colors.onPrimaryContainer]
    : [colors.primaryContainer, colors.tertiary, colors.secondaryContainer, colors.tertiaryContainer];
}

interface Props {
  size: ConfettiSize;
  // keep-comment: where in the window the burst starts
  from: Point;
}

// keep-comment: one burst over the whole screen, then nothing; left out when the phone asks for less motion
export default function Confetti({ size, from }: Props) {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.set(withTiming(1, { duration: FALL_MS, easing: Easing.linear }));
  }, [progress]);

  if (reduceMotion) return null;

  const count = PIECES[size];
  return (
    <View
      testID={`confetti-${size}`}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}
    >
      {Array.from({ length: count }, (_, index) => (
        <Piece key={index} index={index} count={count} from={from} progress={progress} />
      ))}
    </View>
  );
}

interface PieceProps {
  index: number;
  count: number;
  from: Point;
  progress: SharedValue<number>;
}

function Piece({ index, count, from, progress }: PieceProps) {
  const { width, height } = useWindowDimensions();
  // keep-comment: spread over the whole width, wherever the burst starts
  const landingX = width / 2 + (index / (count - 1) - 0.5) * width * 1.1;
  // keep-comment: neighbours differ in speed, turn and shape, so the burst does not look like a row
  const speed = 0.8 + ((index * 7) % 10) / 20;
  const turns = (index % 2 === 0 ? 1 : -1) * (1 + (index % 3));

  const fall = useAnimatedStyle(() => {
    const t = progress.get();
    return {
      opacity: t < FADE_FROM ? 1 : (1 - t) / (1 - FADE_FROM),
      transform: [
        { translateX: from.x + (landingX - from.x) * Math.min(1, t * 2) },
        { translateY: from.y + height * speed * (FALL * t * t - RISE * t) },
        { rotate: `${turns * 360 * t}deg` },
      ],
    };
  });

  const colors = confettiColors(useTheme());
  const color = colors[index % colors.length];
  return <Animated.View style={[s.piece, index % 3 === 0 && s.round, { backgroundColor: color }, fall]} />;
}

const s = StyleSheet.create({
  piece: {
    position: "absolute",
    width: 8,
    height: 12,
  },
  round: {
    height: 8,
    borderRadius: 4,
  },
});
