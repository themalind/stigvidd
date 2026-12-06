// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { Point } from "@/utils/achievements/winding-path";
import { Text } from "react-native-svg";

interface Props {
  point: Point;
  fontSize: number;
  color: string;
  anchor?: "start" | "middle" | "end";
  children: string;
}

// keep-comment: text centred on a point; placed with a transform, since the x and y props are deprecated
export default function TrailText({ point, fontSize, color, anchor = "middle", children }: Props) {
  return (
    <Text
      transform={[{ translateX: point.x }, { translateY: point.y + fontSize * 0.36 }]}
      textAnchor={anchor}
      fontSize={fontSize}
      fontFamily="Inter_600SemiBold"
      fill={color}
    >
      {children}
    </Text>
  );
}
