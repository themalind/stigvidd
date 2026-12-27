// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { type RouteNavigation } from "@/services/open-route-beneath";
import { Stack } from "expo-router";
import { act, renderRouter, type RenderRouterResult } from "expo-router/testing-library";
import { useEffect, useState } from "react";
import { settle } from "./flush";
import { createProviders } from "./render";

const STARTED = Promise.resolve();

// keep-comment: draws nothing until startup is done, like the app's root layout; what is opened in the first effect is lost behind it
export function GatedRoot({ startup = STARTED, onReady }: { startup?: Promise<void>; onReady?: () => void }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    void startup.then(() => setReady(true));
  }, [startup]);
  useEffect(() => {
    if (ready) void Promise.resolve().then(() => onReady?.());
  }, [ready, onReady]);
  if (!ready) return null;
  return <Stack screenOptions={{ headerShown: false }} />;
}

// A root layout with the app's providers, for routes that read the theme, the insets or the network.
export function createProvidedRoot() {
  const { Providers } = createProviders({});
  return function ProvidedRoot() {
    return (
      <Providers>
        <Stack screenOptions={{ headerShown: false }} />
      </Providers>
    );
  };
}

let renderedApp: RenderRouterResult | undefined;

// keep-comment: onReady runs as startup ends, before this returns, as a tap that cold-starts the app does
export async function renderStartingApp(routes: Record<string, unknown>, onReady?: () => void) {
  let finishStartup = () => {};
  const startup = new Promise<void>((resolve) => {
    finishStartup = resolve;
  });
  const gated = { _layout: () => <GatedRoot startup={startup} onReady={onReady} />, ...routes };
  const app = await renderRouter(gated as Parameters<typeof renderRouter>[0], { initialUrl: "/" });
  renderedApp = app;
  // keep-comment: renderRouter turns on fake timers, under which the frame between two navigates never comes
  jest.useRealTimers();
  await act(async () => {
    finishStartup();
  });
  await settle();
  return app;
}

export function renderedNavigation(): RouteNavigation {
  const app = renderedApp;
  if (!app) throw new Error("expected the app to be rendered");
  return { currentPath: () => app.getPathname(), rootState: () => app.getRouterState() };
}

// keep-comment: act would hold back the render a tab mounts in until after the frame wait, so this runs outside it as in the app
export async function navigateOutsideAct(navigate: () => Promise<void>) {
  const actEnvironment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  actEnvironment.IS_REACT_ACT_ENVIRONMENT = false;
  try {
    await navigate();
  } finally {
    actEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
  }
  await settle();
}

type OpenRoute = { name: string; state?: NavigationLevel; params?: { identifier?: string } };
type NavigationLevel = { index?: number; routes: OpenRoute[] };

// keep-comment: the focused one of the given tabs and the screens open in it, the first screen first
export function focusedTab(app: RenderRouterResult, tabs: string[]): { tab: string; routes: OpenRoute[] } {
  let level: NavigationLevel | undefined = app.getRouterState();
  while (level) {
    const focused: OpenRoute | undefined = level.routes[level.index ?? level.routes.length - 1];
    if (!focused) break;
    if (tabs.includes(focused.name)) return { tab: focused.name, routes: focused.state?.routes ?? [] };
    level = focused.state;
  }
  throw new Error("expected a focused tab stack");
}
