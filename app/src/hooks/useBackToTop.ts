// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { useCallback, useState } from "react";
import type { NativeScrollEvent, NativeSyntheticEvent } from "react-native";

// keep-comment: in screen heights, so a page too short to need the button never shows it
export const BACK_TO_TOP_SCREENS = 1.5;

type ScrollHandler = (event: NativeSyntheticEvent<NativeScrollEvent>) => void;

export function useBackToTop(screenOnScroll?: ScrollHandler) {
  const [visible, setVisible] = useState(false);

  const onScroll: ScrollHandler = (event) => {
    const { contentOffset, layoutMeasurement } = event.nativeEvent;
    setVisible(contentOffset.y > layoutMeasurement.height * BACK_TO_TOP_SCREENS);
    screenOnScroll?.(event);
  };

  const hide = useCallback(() => {
    setVisible(false);
  }, []);

  return { visible, onScroll, hide };
}
