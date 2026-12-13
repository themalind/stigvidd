// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { act, fireEvent } from "@testing-library/react-native";
import type { TestInstance } from "test-renderer";

// fireEvent also waits for what the handler returns, so a request the test holds open would hang it. keep-comment: RNTL 14 returns the handler's promise from an async function
export async function pressWhileHeld(element: TestInstance) {
  // eslint-disable-next-line no-restricted-syntax -- userEvent would await the held handler
  void fireEvent.press(element);
  await new Promise((resolve) => setTimeout(resolve, 0));
  await settle();
}

// keep-comment: for what is already resolved; wait for anything still on its way with findBy* or waitFor
export async function settle() {
  // eslint-disable-next-line testing-library/no-unnecessary-act -- the one place that flushes on purpose
  await act(async () => {});
}

// Gives something unwanted every chance to show up before a test asserts that it did not.
// keep-comment: macrotask ticks, since react-query notifies on a zero-delay timer
export async function drainTimers(ticks = 20) {
  for (let tick = 0; tick < ticks; tick++) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}
