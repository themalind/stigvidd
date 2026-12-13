// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { render } from "@testing-library/react-native";
import { ComponentRef, createRef } from "react";
import { View } from "react-native";

type MeasureInWindow = (callback: (x: number, y: number, width: number, height: number) => void) => void;

export const MEASURED_RECT = { x: 300, y: 50, width: 24, height: 24 };

// Call in beforeEach; Jest restores it before the next test. keep-comment: package.json's restoreMocks
// keep-comment: under Jest measureInWindow never calls back (no layout), so gated UI never appears
// keep-comment: (docs/notes/app-component-testing-what-layout-can-be-asserted.md); the rect is made up
export async function stubMeasureInWindow() {
  const ref = createRef<ComponentRef<typeof View>>();
  const probe = await render(<View ref={ref} collapsable={false} />);
  const prototype = Object.getPrototypeOf(ref.current) as { measureInWindow: MeasureInWindow };
  await probe.unmount();

  const { x, y, width, height } = MEASURED_RECT;
  jest.spyOn(prototype, "measureInWindow").mockImplementation((callback) => callback(x, y, width, height));
}
