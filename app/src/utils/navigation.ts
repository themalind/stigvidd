// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

let lastNavMs = 0;

// Lets the next navigation through at once, for tests.
export function resetNavigationGuard(): void {
  lastNavMs = 0;
}

export function guardedNavigate(fn: () => void, debounceMs = 500) {
  const now = Date.now();
  if (now - lastNavMs < debounceMs) return;
  lastNavMs = now;
  fn();
}
