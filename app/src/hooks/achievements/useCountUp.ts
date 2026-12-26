// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { useEffect, useState } from "react";
import { useReducedMotion } from "react-native-reanimated";

// keep-comment: the index to show now, from 0 to the last; the last at once when the phone asks for less motion
export function useCountUp(count: number, stepMs: number): number {
  const last = count - 1;
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(reduceMotion ? last : 0);

  useEffect(() => {
    if (index >= last) return;
    const timer = setTimeout(() => setIndex(index + 1), stepMs);
    return () => clearTimeout(timer);
  }, [index, last, stepMs]);

  return Math.min(index, last);
}
