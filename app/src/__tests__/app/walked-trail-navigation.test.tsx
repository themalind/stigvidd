// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { focusedTab, navigateOutsideAct, renderStartingApp, renderedNavigation } from "@/test/navigation";
import { page } from "@/test/page";
import { TrailStack } from "@/data/types";
import { openRouteBeneath } from "@/services/open-route-beneath";
import { walkedTrailRoutes } from "@/utils/trail/trail-routes";
import { Stack, Tabs, router } from "expo-router";
import { act, type RenderRouterResult } from "expo-router/testing-library";
import * as homeLayout from "@/app/(tabs)/(home)/_layout";
import * as mapLayout from "@/app/(tabs)/(map)/_layout";
import * as trailsLayout from "@/app/(tabs)/trails/_layout";
import * as profileLayout from "@/app/(tabs)/(profile-stack)/_layout";
import * as eventsLayout from "@/app/(tabs)/events/_layout";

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

const GROUPS = Object.values(STACKS).map(({ group }) => group);

function renderApp(onReady?: () => void) {
  const routes: Record<string, unknown> = {
    "(tabs)/_layout": () => (
      <Tabs>
        {GROUPS.map((group) => (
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
  return renderStartingApp(routes, onReady);
}

function openWalk(stack: TrailStack) {
  const { follow, trail } = walkedTrailRoutes({ identifier: "rya", name: "Rya åsar", stack });
  return openRouteBeneath(follow, trail, renderedNavigation(), "Walked trail route");
}

function tapBar(stack: TrailStack) {
  return navigateOutsideAct(() => openWalk(stack));
}

function openStack(app: RenderRouterResult): { tab: string; stack: string[] } {
  const { tab, routes } = focusedTab(app, GROUPS);
  return { tab, stack: routes.map((route) => route.name) };
}

const ALL_STACKS = Object.keys(STACKS) as TrailStack[];

describe.each(ALL_STACKS)("a walk started in %s", (stack) => {
  const { group, root } = STACKS[stack];
  const expected = { tab: group, stack: [root, "trail/[identifier]", "follow/[identifier]"] };

  it.each(ALL_STACKS)("opens from the %s tab over the trail page and the tab's first screen", async (from) => {
    const app = await renderApp();
    await act(() => router.navigate(`/(tabs)/${STACKS[from].group}/${STACKS[from].root}` as never));

    await tapBar(stack);

    expect(openStack(app)).toEqual(expected);
    await act(() => router.back());
    expect(openStack(app).stack.at(-1)).toBe("trail/[identifier]");
    await act(() => router.back());
    expect(openStack(app)).toEqual({ tab: group, stack: [root] });
  });

  it.each(["trail/[identifier]", "follow/[identifier]"])(
    "opens over its own trail page while another tab shows the same trail's %s",
    async (screen) => {
      const other = stack === "home" ? STACKS.map : STACKS.home;
      const app = await renderApp();
      await act(() => router.navigate(`/(tabs)/${other.group}/${screen.replace("[identifier]", "rya")}` as never));

      await tapBar(stack);

      expect(openStack(app)).toEqual(expected);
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

    expect(openStack(app)).toEqual(expected);
  });
});
