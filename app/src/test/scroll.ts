// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { BACK_TO_TOP_SCREENS } from "@/hooks/useBackToTop";
import { fireEvent, screen } from "@testing-library/react-native";

const SCREEN_HEIGHT = 800;

// keep-comment: the first position where the back-to-top button shows
export const FAR_DOWN = SCREEN_HEIGHT * BACK_TO_TOP_SCREENS + 1;

// keep-comment: under Jest nothing has a layout to scroll, so the position arrives through onScroll
export async function scrollTo(testID: string, y: number) {
  await fireEvent.scroll(screen.getByTestId(testID), {
    nativeEvent: {
      contentOffset: { x: 0, y },
      contentSize: { width: 390, height: SCREEN_HEIGHT * 5 },
      layoutMeasurement: { width: 390, height: SCREEN_HEIGHT },
    },
  });
}
