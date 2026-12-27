// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import * as profileLayout from "@/app/(tabs)/(profile-stack)/_layout";
import guestSettingsRoute from "@/app/(tabs)/(profile-stack)/guest/settings";
import SettingsMenu from "@/components/settings/settings-menu";
import { PROFILE_SETTINGS_ROUTES } from "@/components/settings/settings-routes";
import { settle } from "@/test/flush";
import { createProvidedRoot } from "@/test/navigation";
import { page } from "@/test/page";
import { profileRoutes } from "@/test/profile-screens";
import { mockSession, setSignedIn } from "@/test/session";
import { screensInTab } from "@/utils/navigation";
import { userEvent } from "@testing-library/react-native";
import { type Href, router, Tabs } from "expo-router";
import { act, renderRouter, screen } from "expo-router/testing-library";

const user = userEvent.setup();

async function changeSession(signedIn: boolean) {
  await act(async () => setSignedIn(signedIn));
  await settle();
}

async function open(route: Href) {
  await act(async () => router.navigate(route));
  await settle();
}

async function goBack() {
  await act(async () => router.back());
  await settle();
}

async function pressRow(label: string) {
  await user.press(screen.getByText(label));
  await settle();
}

async function renderProfileTab(signedIn: boolean) {
  mockSession(signedIn);
  const app = await renderRouter(
    {
      _layout: createProvidedRoot(),
      "(tabs)/_layout": () => (
        <Tabs>
          <Tabs.Screen name="(home)/index" />
          <Tabs.Screen name="(profile-stack)" />
        </Tabs>
      ),
      "(tabs)/(home)/index": page("start"),
      "(tabs)/(profile-stack)/_layout": profileLayout,
      ...profileRoutes(),
      "(tabs)/(profile-stack)/guest/settings": guestSettingsRoute,
      "(tabs)/(profile-stack)/profile-page": () => <SettingsMenu routes={PROFILE_SETTINGS_ROUTES} />,
    },
    { initialUrl: "/" },
  );
  await open("/(tabs)/(profile-stack)" as Href);
  return {
    path: () => app.getPathname(),
    profileStack: () => screensInTab(app.getRouterState(), "(profile-stack)"),
  };
}

const ROWS: [string, string][] = [
  ["Tema", "theme"],
  ["Integritet", "privacy"],
  ["Om Stigvidd", "about"],
];

describe.each(ROWS)("%s", (label, screenName) => {
  it("signed in, opens from the profile and goes back to it", async () => {
    const app = await renderProfileTab(true);

    await pressRow(label);
    expect(app.path()).toBe(`/${screenName}`);
    expect(screen.getByText(screenName)).toBeOnTheScreen();

    await goBack();
    expect(app.path()).toBe("/profile-page");
  });

  it("signed out, opens from the settings and goes back the same way", async () => {
    const app = await renderProfileTab(false);
    await open("/(tabs)/(profile-stack)/guest/settings");

    await pressRow(label);
    expect(app.path()).toBe(`/guest/${screenName}`);
    expect(screen.getByText(`guest/${screenName}`)).toBeOnTheScreen();

    await goBack();
    expect(app.path()).toBe("/guest/settings");
    await goBack();
    expect(app.path()).toBe("/login");
  });

  it("gives way to login when the session ends, and to the profile after the next login", async () => {
    const app = await renderProfileTab(true);
    await pressRow(label);

    await changeSession(false);
    expect(app.profileStack()).toEqual(["login"]);

    await changeSession(true);
    expect(app.profileStack()).toEqual(["profile-page"]);
  });

  it("gives way to the profile when a login happens while it is open", async () => {
    const app = await renderProfileTab(false);
    await open("/(tabs)/(profile-stack)/guest/settings");
    await pressRow(label);

    await changeSession(true);
    expect(app.profileStack()).toEqual(["profile-page"]);
  });
});
