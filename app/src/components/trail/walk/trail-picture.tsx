// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import PictureBand from "@/components/dialog/picture-band";
import { buildRouteThumbnail } from "@/components/hike/build-route-thumbnail";
import { useMemo } from "react";
import { useTheme } from "react-native-paper";
import Svg, { Circle, Path } from "react-native-svg";

const WIDTH = 280;
const HEIGHT = 170;
const PADDING = 22;

interface Props {
  path: GeoJSON.Position[];
}

// keep-comment: the trail's own shape on a coloured band; nothing while the trail has no line to draw
export default function TrailPicture({ path }: Props) {
  const { colors } = useTheme();
  const route = useMemo(() => buildRouteThumbnail(path, WIDTH, HEIGHT, PADDING), [path]);

  if (!route) return null;

  const line = { d: route.d, fill: "none", strokeLinecap: "round", strokeLinejoin: "round" } as const;
  return (
    <PictureBand testID="trail-picture" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={WIDTH} height={HEIGHT}>
        <Path {...line} stroke={colors.surface} strokeWidth={14} />
        <Path {...line} stroke={colors.primary} strokeWidth={6} />
        <Circle
          cx={route.start[0]}
          cy={route.start[1]}
          r={9}
          fill={colors.primary}
          stroke={colors.surface}
          strokeWidth={3}
        />
      </Svg>
    </PictureBand>
  );
}
