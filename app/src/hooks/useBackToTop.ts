// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { useCallback, useRef, useState } from "react";
import type { NativeScrollEvent, NativeSyntheticEvent } from "react-native";

export const BACK_TO_TOP_OFFSET = 400;

interface OffsetScrollable {
  scrollToOffset: (params: { offset: number; animated?: boolean }) => void;
}

interface PositionScrollable {
  scrollTo: (params: { y: number; animated?: boolean }) => void;
}

interface ResponderScrollable {
  getScrollResponder: () => PositionScrollable | null | undefined;
}

export type TopScrollable = OffsetScrollable | PositionScrollable | ResponderScrollable;

export function useBackToTop<T extends TopScrollable>() {
  const ref = useRef<T>(null);
  const [visible, setVisible] = useState(false);

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    setVisible(event.nativeEvent.contentOffset.y > BACK_TO_TOP_OFFSET);
  };

  const scrollToTop = () => {
    const target = ref.current;
    if (!target) return;
    if ("scrollToOffset" in target) {
      target.scrollToOffset({ offset: 0, animated: true });
    } else if ("scrollTo" in target) {
      target.scrollTo({ y: 0, animated: true });
    } else {
      target.getScrollResponder()?.scrollTo({ y: 0, animated: true });
    }
  };

  const hide = useCallback(() => {
    setVisible(false);
  }, []);

  return { ref, visible, onScroll, scrollToTop, hide };
}
