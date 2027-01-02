// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { router } from "expo-router";
import { logger } from "./logger";

export type RouteNavigation = {
  currentPath: () => string;
  rootState: () => unknown;
};

type NavigationLevel = {
  index?: number;
  routes: { name: string; params?: object; state?: NavigationLevel }[];
};

// About two seconds. keep-comment: a screen that never lands must not swallow the tap
const MAX_FRAMES_TO_LAND = 120;

function navigateAnchored(route: string) {
  router.navigate(route as never, { withAnchor: true });
}

// keep-comment: the path expo-router shows for a route: its groups and query dropped, its params decoded
export function pathOf(route: string): string {
  const [path = route] = route.split("?");
  return decodeURIComponent(path.replace(/\/\([^/]+\)/g, ""));
}

export function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

// A navigator that has not mounted holds its target in the params of the route above it. keep-comment: non-obvious react-navigation state
function hasMountedTarget(root: unknown): boolean {
  let level = root as NavigationLevel | undefined;
  while (level) {
    const focused = level.routes[level.index ?? level.routes.length - 1];
    if (!focused) return false;
    if (!focused.state) return !focused.params || !("screen" in focused.params);
    level = focused.state;
  }
  return false;
}

function focusedRouteNames(root: unknown): string[] {
  const names: string[] = [];
  let level = root as NavigationLevel | undefined;
  while (level) {
    const focused = level.routes[level.index ?? level.routes.length - 1];
    if (!focused) break;
    names.push(focused.name);
    level = focused.state;
  }
  return names;
}

// keep-comment: the path drops groups, so (home), (map) and (profile-stack) share /trail/<id>; the focused routes tell them apart
function isShown(route: string, navigation: RouteNavigation): boolean {
  if (pathOf(route) !== navigation.currentPath()) return false;
  const shown = focusedRouteNames(navigation.rootState());
  return (route.match(/\([^/]+\)/g) ?? []).every((group) => shown.includes(group));
}

async function untilLanded(route: string, navigation: RouteNavigation, label: string) {
  for (let frame = 0; frame < MAX_FRAMES_TO_LAND; frame++) {
    if (isShown(route, navigation) && hasMountedTarget(navigation.rootState())) return;
    await nextFrame();
  }
  logger.warn(`${label} did not land`, { path: pathOf(route), currentPath: navigation.currentPath() });
}

// Without the anchor, a tab that has not mounted gets only this screen: back leaves the tab and a tab press does nothing. keep-comment: docs/notes/router-push-into-unmounted-tab-has-no-back.md
// keep-comment: label names the caller in the warning when the screen beneath never lands; alerts match on it
export async function openRouteBeneath(
  route: string,
  beneath: string | undefined,
  navigation: RouteNavigation,
  label: string,
): Promise<void> {
  // The target already open has what it had beneath it, and a screen on top would add a copy of the target. keep-comment: why the current path is checked
  if (beneath && !isShown(route, navigation)) {
    navigateAnchored(beneath);
    // A tab that has not mounted keeps only the latest navigate, so the first must land before the second. keep-comment: measured, a fixed frame loses the event under load
    await untilLanded(beneath, navigation, label);
  }
  navigateAnchored(route);
}
