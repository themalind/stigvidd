// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { getAreas } from "@/api/areas";
import { getPopularContributedTrails } from "@/api/trails";
import NotFoundScreen from "@/app/+not-found";
import * as profileLayout from "@/app/(tabs)/(profile-stack)/_layout";
import * as trailsLayout from "@/app/(tabs)/trails/_layout";
import NotAuthenticatedDialog from "@/components/auth/not-authenticated-msg-dialog";
import SignInPrompt from "@/components/auth/sign-in-prompt";
import GetStartedCard from "@/components/home/get-started-card";
import NearbyAreas from "@/components/home/nearby-areas";
import PopularContributions from "@/components/home/popular-contributions";
import SettingsDrawer from "@/components/settings/drawer";
import UserTrailCollection from "@/components/user/user-trail-collection";
import { cityArea } from "@/test/fixtures/area";
import { trailCard } from "@/test/fixtures/trail";
import { settle } from "@/test/flush";
import { page } from "@/test/page";
import { PROFILE_SCREENS } from "@/test/profile-screens";
import { createProviders } from "@/test/render";
import { screensInTab } from "@/utils/navigation";
import { userEvent } from "@testing-library/react-native";
import { type Href, Stack, Tabs, router } from "expo-router";
import { act, renderRouter, screen, type RenderRouterResult } from "expo-router/testing-library";
import type { ReactElement } from "react";

const user = userEvent.setup();

jest.mock("@/api/areas");
jest.mock("@/api/trails");

jest.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ isAuthenticated: false, logout: jest.fn() }),
}));

jest.mock("@/hooks/location/useUserLocation", () => ({
  useUserLocation: () => ({ data: { latitude: 57.721, longitude: 12.94, isFallback: true }, isPending: false }),
  useRealUserLocation: () => null,
}));

const HOME = "/(tabs)/(home)";
const TRAILS = {
  tab: "trails",
  deep: ["/(tabs)/trails", "/trails/trail/t1"],
  deepStack: ["index", "trail/[identifier]"],
  start: "index",
  path: "/trails",
} as const;
const LOGIN = {
  tab: "(profile-stack)",
  deep: ["/(tabs)/(profile-stack)/login", "/(tabs)/(profile-stack)/verify-email"],
  deepStack: ["login", "verify-email"],
  start: "login",
  path: "/login",
} as const;

const TRAIL_SCREENS = [
  "index",
  "trail/[identifier]",
  "follow/[identifier]",
  "guide",
  "area/[identifier]",
  "area/map/[identifier]",
];

// The path is the same with a second copy of the start screen on top. keep-comment: why the tests read the stack
function stackOf(app: RenderRouterResult, tab: string): string[] | undefined {
  return screensInTab(app.getRouterState(), tab);
}

async function renderApp(home: ReactElement) {
  const { Providers } = createProviders({});
  const app = await renderRouter(
    {
      _layout: () => (
        <Providers>
          <Stack screenOptions={{ headerShown: false }} />
        </Providers>
      ),
      "+not-found": NotFoundScreen,
      "(tabs)/_layout": () => (
        <Tabs>
          <Tabs.Screen name="(home)" />
          <Tabs.Screen name="trails" />
          <Tabs.Screen name="(profile-stack)" />
        </Tabs>
      ),
      "(tabs)/(home)/_layout": () => <Stack />,
      "(tabs)/(home)/index": () => home,
      "(tabs)/(home)/guide": page("guide"),
      "(tabs)/trails/_layout": trailsLayout,
      ...Object.fromEntries(TRAIL_SCREENS.map((name) => [`(tabs)/trails/${name}`, page(name)])),
      "(tabs)/(profile-stack)/_layout": profileLayout,
      ...Object.fromEntries(PROFILE_SCREENS.map((name) => [`(tabs)/(profile-stack)/${name}`, page(name)])),
    },
    { initialUrl: "/" },
  );
  await settle();
  return app;
}

async function visit(...paths: readonly string[]) {
  for (const path of paths) {
    await act(async () => router.navigate(path as Href));
  }
}

async function press(role: "button" | "link", name: string) {
  await user.press(await screen.findByRole(role, { name }));
  await settle();
}

const nothing = () => {};

const EMPTY_STATE = {
  icon: "cards-heart",
  titleKey: "emptyState.favorites.title",
  bodyKey: "emptyState.favorites.body",
  stepKeys: ["emptyState.favorites.open"],
} as const;

const BUTTONS: [string, ReactElement, "button" | "link", string, typeof TRAILS | typeof LOGIN][] = [
  ["show all areas", <NearbyAreas key="b" />, "link", "Visa alla", TRAILS],
  ["show all walks", <PopularContributions key="b" />, "link", "Visa alla", TRAILS],
  [
    "find trails from an empty collection",
    <UserTrailCollection
      key="b"
      title="Favoriter"
      emptyState={{ ...EMPTY_STATE, stepKeys: [...EMPTY_STATE.stepKeys] }}
      trails={[]}
      onDelete={nothing}
    />,
    "button",
    "Hitta leder",
    TRAILS,
  ],
  ["log in from the drawer", <SettingsDrawer key="b" visible onDismiss={nothing} />, "button", "Logga in", LOGIN],
  ["log in from the start card", <GetStartedCard key="b" signedIn={false} />, "button", "Logga in", LOGIN],
  ["log in from the prompt", <SignInPrompt key="b" message="Bara för inloggade" />, "button", "Logga in", LOGIN],
  [
    "log in from the dialog",
    <NotAuthenticatedDialog key="b" infoMessage="Bara för inloggade" visible onDissmiss={nothing} />,
    "button",
    "Logga in",
    LOGIN,
  ],
];

// The router reports an action no navigator took only here.
let consoleError: jest.SpyInstance;

beforeEach(() => {
  consoleError = jest.spyOn(console, "error");
  jest.mocked(getAreas).mockResolvedValue([cityArea()]);
  jest
    .mocked(getPopularContributedTrails)
    .mockResolvedValue([
      trailCard({ contribution: { submitterNickName: null, publishedAt: "2026-09-02T10:00:00Z", likeCount: 1 } }),
    ]);
});

describe.each(BUTTONS)("%s", (_, element, role, name, target) => {
  it("leaves only the start screen in a tab that had another screen open", async () => {
    const app = await renderApp(element);
    await visit(...target.deep, HOME);
    expect(stackOf(app, target.tab)).toEqual(target.deepStack);

    await press(role, name);

    expect(app.getPathname()).toBe(target.path);
    expect(stackOf(app, target.tab)).toEqual([target.start]);
    expect(consoleError).not.toHaveBeenCalled();
  });

  it("opens the start screen of a tab that has not been opened", async () => {
    const app = await renderApp(element);

    await press(role, name);

    expect(app.getPathname()).toBe(target.path);
    expect(stackOf(app, target.tab)).toEqual([target.start]);
    expect(consoleError).not.toHaveBeenCalled();
  });

  it("adds nothing to a tab already on its start screen", async () => {
    const app = await renderApp(element);
    await visit(target.deep[0], HOME);

    await press(role, name);

    expect(app.getPathname()).toBe(target.path);
    expect(stackOf(app, target.tab)).toEqual([target.start]);
    expect(consoleError).not.toHaveBeenCalled();
  });
});

it("goes back from the trail list to the start tab, past a trail left open", async () => {
  const app = await renderApp(<NearbyAreas />);
  await visit(...TRAILS.deep, HOME);
  await press("link", "Visa alla");

  await act(async () => router.back());

  expect(app.getPathname()).toBe("/");
});

it("keeps the map open beneath the trail list while a trail is followed, and goes back to it", async () => {
  const app = await renderApp(<NearbyAreas />);
  await visit(...TRAILS.deep, "/trails/follow/t1", HOME);

  await press("link", "Visa alla");

  expect(app.getPathname()).toBe("/trails");
  expect(stackOf(app, "trails")).toEqual(["index", "trail/[identifier]", "follow/[identifier]", "index"]);

  await act(async () => router.back());

  expect(app.getPathname()).toBe("/trails/follow/t1");
});

it.each([
  ["the start tab", ["/(tabs)/(home)/guide"]],
  ["another tab", ["/(tabs)/(home)/guide", ...TRAILS.deep]],
])("goes home from an unknown page opened over %s, leaving nothing beneath", async (_, paths) => {
  const app = await renderApp(page("Start")());
  await visit(...paths, "/no/such/page");

  await press("button", "Gå till startsidan");

  expect(app.getPathname()).toBe("/");
  expect(app.getRouterState()?.routes.flatMap((root) => root.state?.routes.map((route) => route.name))).toEqual([
    "(tabs)",
  ]);
  expect(stackOf(app, "(home)")).toEqual(["index"]);
});
