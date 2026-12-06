// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { TrailStack } from "@/data/types";
import { openRouteBeneath } from "@/services/open-route-beneath";
import { walkedTrailRoutes } from "@/utils/trail/trail-routes";
import { Stack, Tabs, router } from "expo-router";
import { act, renderRouter, type RenderRouterResult } from "expo-router/testing-library";
import { useEffect, useState } from "react";
import { Text } from "react-native";
import * as homeLayout from "@/app/(tabs)/(home)/_layout";
import * as mapLayout from "@/app/(tabs)/(map)/_layout";
import * as trailsLayout from "@/app/(tabs)/trails/_layout";
import * as profileLayout from "@/app/(tabs)/(profile-stack)/_layout";
import * as eventsLayout from "@/app/(tabs)/events/_layout";

function page(label: string) {
  return function Page() {
    return <Text>{label}</Text>;
  };
}

function PlainStack() {
  return <Stack screenOptions={{ headerShown: false }} />;
}

// keep-comment: each tab's real layout module, so its anchor setting is the one under test; the screens are stand-ins
const STACKS: Record<TrailStack, { group: string; layout: object; root: string }> = {
  home: { group: "(home)", layout: homeLayout, root: "index" },
  map: { group: "(map)", layout: mapLayout, root: "index" },
  trails: { group: "trails", layout: trailsLayout, root: "index" },
  profile: { group: "(profile-stack)", layout: profileLayout, root: "profile-page" },
  events: { group: "events", layout: eventsLayout, root: "index" },
};

// Like the app's root layout, it draws nothing until startup is done. keep-comment: reproduces the cold-start order
function GatedRoot({ startup, onReady }: { startup: Promise<void>; onReady?: () => void }) {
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

let renderedApp: RenderRouterResult | undefined;

async function renderApp(onReady?: () => void) {
  let finishStartup = () => {};
  const startup = new Promise<void>((resolve) => {
    finishStartup = resolve;
  });
  const routes: Record<string, unknown> = {
    _layout: () => <GatedRoot startup={startup} onReady={onReady} />,
    "(tabs)/_layout": () => (
      <Tabs>
        {Object.values(STACKS).map(({ group }) => (
          <Tabs.Screen key={group} name={group} />
        ))}
      </Tabs>
    ),
  };
  for (const { group, layout, root } of Object.values(STACKS)) {
    routes[`(tabs)/${group}/_layout`] = { ...layout, default: PlainStack };
    for (const name of [root, "trail/[identifier]", "follow/[identifier]"]) {
      routes[`(tabs)/${group}/${name}`] = page(`${group} ${name}`);
    }
  }
  const app = await renderRouter(routes as Parameters<typeof renderRouter>[0], { initialUrl: "/" });
  renderedApp = app;
  // renderRouter turns on fake timers, under which the frame between two navigates never comes. keep-comment: hidden test-kit behaviour
  jest.useRealTimers();
  await act(async () => {
    finishStartup();
  });
  await act(async () => {});
  return app;
}

function openWalk(stack: TrailStack) {
  const app = renderedApp;
  if (!app) throw new Error("expected the app to be rendered");
  const { follow, trail } = walkedTrailRoutes({ identifier: "rya", name: "Rya åsar", stack });
  return openRouteBeneath(
    follow,
    trail,
    { currentPath: () => app.getPathname(), rootState: () => app.getRouterState() },
    "Walked trail route",
  );
}

// keep-comment: act would hold back the render a tab mounts in until after the frame wait, so this runs outside it as in the app
async function tapBar(stack: TrailStack) {
  const actEnvironment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  actEnvironment.IS_REACT_ACT_ENVIRONMENT = false;
  await openWalk(stack);
  actEnvironment.IS_REACT_ACT_ENVIRONMENT = true;
  await act(async () => {});
}

type NavigationLevel = {
  index?: number;
  routes: { name: string; state?: NavigationLevel; params?: { identifier?: string } }[];
};

const GROUPS = new Set(Object.values(STACKS).map(({ group }) => group));

function focusedTab(app: RenderRouterResult): { tab: string; stack: string[] } {
  let level = app.getRouterState();
  while (level) {
    const focused: NavigationLevel["routes"][number] | undefined = level.routes[level.index ?? level.routes.length - 1];
    if (!focused) break;
    if (GROUPS.has(focused.name)) {
      return { tab: focused.name, stack: (focused.state?.routes ?? []).map((route) => route.name) };
    }
    level = focused.state;
  }
  throw new Error("expected a focused tab stack");
}

const ALL_STACKS = Object.keys(STACKS) as TrailStack[];

describe.each(ALL_STACKS)("a walk started in %s", (stack) => {
  const { group, root } = STACKS[stack];
  const expected = { tab: group, stack: [root, "trail/[identifier]", "follow/[identifier]"] };

  it.each(ALL_STACKS)("opens from the %s tab over the trail page and the tab's first screen", async (from) => {
    const app = await renderApp();
    await act(() => router.navigate(`/(tabs)/${STACKS[from].group}/${STACKS[from].root}` as never));

    await tapBar(stack);

    expect(focusedTab(app)).toEqual(expected);
    await act(() => router.back());
    expect(focusedTab(app).stack.at(-1)).toBe("trail/[identifier]");
    await act(() => router.back());
    expect(focusedTab(app)).toEqual({ tab: group, stack: [root] });
  });

  it.each(["trail/[identifier]", "follow/[identifier]"])(
    "opens over its own trail page while another tab shows the same trail's %s",
    async (screen) => {
      const other = stack === "home" ? STACKS.map : STACKS.home;
      const app = await renderApp();
      await act(() => router.navigate(`/(tabs)/${other.group}/${screen.replace("[identifier]", "rya")}` as never));

      await tapBar(stack);

      expect(focusedTab(app)).toEqual(expected);
    },
  );

  it("opens the same way on a cold start", async () => {
    let opened: Promise<void> | undefined;
    const app = await renderApp(() => {
      opened = openWalk(stack);
    });
    await act(async () => {
      await opened;
    });

    expect(focusedTab(app)).toEqual(expected);
  });
});
