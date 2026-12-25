// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

interface NavigationLevel {
  routes: readonly { name: string; state?: NavigationLevel }[];
}

// The screens open in a tab's stack, first to last, whether or not the tab is shown; undefined when it has none.
export function screensInTab(state: NavigationLevel | undefined, tab: string): string[] | undefined {
  for (const route of state?.routes ?? []) {
    if (route.name === tab) return route.state?.routes.map((screen) => screen.name);
    const found = screensInTab(route.state, tab);
    if (found) return found;
  }
  return undefined;
}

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
