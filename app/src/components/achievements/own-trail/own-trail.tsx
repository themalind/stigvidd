// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { isBadgeIconKey } from "@/constants/badge-icons";
import { Achievement } from "@/data/types";
import { flagsOf, milestonesOf, ownTrailLayout, OwnTrailWindow } from "@/utils/achievements/own-trail-layout";
import {
  bendsOf,
  openGroundAt,
  pathData,
  pointAt,
  windingPath,
  WindingPathShape,
} from "@/utils/achievements/winding-path";
import { formatFloored } from "@/utils/format/format-distance";
import { useEffect, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { useTheme } from "react-native-paper";
import Animated, {
  Easing,
  useAnimatedProps,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { BACKDROP_OPACITY, ownTrailColors } from "./own-trail-colors";
import TrailFlag from "./trail-flag";
import TrailMilestone from "./trail-milestone";
import TrailScenery from "./trail-scenery";
import WalkingDot from "./walking-dot";
import YouBubble from "./you-bubble";

const AnimatedPath = Animated.createAnimatedComponent(Path);

export type OwnTrailVariant = "full" | "mini";

interface VariantShape extends WindingPathShape {
  window: OwnTrailWindow;
  band: number;
  walked: number;
  ahead: number;
  stop: number;
  fontSize: number;
  dot: number;
}

const SHAPES: Record<OwnTrailVariant, VariantShape> = {
  full: {
    width: 370,
    height: 430,
    direction: "up",
    turns: 2.25,
    margin: 34,
    window: { behind: 3, ahead: 2 },
    band: 14,
    walked: 6,
    ahead: 3,
    stop: 18,
    fontSize: 12,
    dot: 11,
  },
  mini: {
    width: 334,
    height: 64,
    direction: "across",
    turns: 1.5,
    margin: 14,
    window: { behind: 2, ahead: 1 },
    band: 10,
    walked: 4,
    ahead: 2,
    stop: 12,
    fontSize: 9,
    dot: 7,
  },
};

const WALK_DELAY_MS = 400;
const WALK_MS = 1800;
// keep-comment: until the dot has walked from fromKm to totalKm
export const WALK_ARRIVES_MS = WALK_DELAY_MS + WALK_MS;

interface Props {
  variant: OwnTrailVariant;
  totalKm: number;
  achievements: Achievement[];
  // keep-comment: set, the dot walks here from fromKm and lights the milestones it passes
  fromKm?: number;
}

// keep-comment: the user's total km as a winding trail: reached milestones filled, those ahead dashed, flags where badges were unlocked
export default function OwnTrail({ variant, totalKm, achievements, fromKm }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const colors = ownTrailColors(theme);
  const reduceMotion = useReducedMotion();
  const shape = SHAPES[variant];
  const full = variant === "full";

  const path = useMemo(() => windingPath(shape), [shape]);
  const layout = useMemo(
    () =>
      ownTrailLayout(
        totalKm,
        milestonesOf(achievements),
        full ? flagsOf(achievements) : [],
        shape.window,
        full ? bendsOf(shape) : [],
      ),
    [totalKm, achievements, full, shape],
  );
  const youAt = layout.at(totalKm);
  const walking = fromKm !== undefined && fromKm < totalKm && !reduceMotion;

  const progress = useSharedValue(walking ? layout.at(fromKm) : youAt);
  useEffect(() => {
    progress.set(
      walking
        ? withDelay(WALK_DELAY_MS, withTiming(youAt, { duration: WALK_MS, easing: Easing.inOut(Easing.quad) }))
        : youAt,
    );
  }, [progress, walking, youAt]);

  const walkedProps = useAnimatedProps(() => ({ strokeDashoffset: path.length * (1 - progress.get()) }));

  const d = pathData(path);
  const you = pointAt(path, youAt);
  const next = layout.next;
  const km = formatFloored(totalKm);
  const label = next ? t("ownTrail.label", { km, next: next.km }) : t("ownTrail.labelDone", { km });

  return (
    <View style={{ aspectRatio: shape.width / shape.height }}>
      <Svg
        testID={`own-trail-${variant}`}
        width="100%"
        height="100%"
        viewBox={`0 0 ${shape.width} ${shape.height}`}
        accessible
        accessibilityRole="image"
        accessibilityLabel={label}
      >
        {layout.scenery.map((scenery) => (
          <TrailScenery
            key={scenery.at}
            scenery={scenery}
            point={openGroundAt(path, shape, scenery.at)}
            colors={colors}
          />
        ))}

        <Path
          d={d}
          fill="none"
          stroke={colors.text}
          strokeOpacity={BACKDROP_OPACITY}
          strokeWidth={shape.band}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Path
          d={d}
          fill="none"
          stroke={colors.muted}
          strokeWidth={shape.ahead}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={`1 ${shape.ahead * 3}`}
        />
        <AnimatedPath
          d={d}
          fill="none"
          stroke={colors.walked}
          strokeWidth={shape.walked}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={`${path.length} ${path.length}`}
          animatedProps={walkedProps}
        />

        {layout.flags.flatMap((flag) =>
          isBadgeIconKey(flag.iconKey)
            ? [<TrailFlag key={flag.key} badgeKey={flag.key} point={pointAt(path, flag.at)} colors={colors} />]
            : [],
        )}

        {layout.stops.map((stop) => (
          <TrailMilestone
            key={stop.milestone.key}
            stop={stop}
            point={pointAt(path, stop.at)}
            radius={shape.stop}
            fontSize={shape.fontSize}
            progress={progress}
            reached={stop.milestone.km <= totalKm}
            colors={colors}
          />
        ))}

        {full && fromKm === undefined && (
          <YouBubble point={you} width={shape.width} colors={colors} text={t("ownTrail.you", { km })} />
        )}
      </Svg>
      <WalkingDot
        path={path}
        shape={shape}
        progress={progress}
        radius={shape.dot}
        colors={colors}
        pulse={!reduceMotion}
      />
    </View>
  );
}
