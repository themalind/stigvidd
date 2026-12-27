// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import * as profileLayout from "@/app/(tabs)/(profile-stack)/_layout";
import settingsRoute from "@/app/(tabs)/(profile-stack)/settings";
import SettingsMenu from "@/components/settings/settings-menu";
import { settle } from "@/test/flush";
import { createProvidedRoot } from "@/test/navigation";
import { page } from "@/test/page";
import { profileRoutes } from "@/test/profile-screens";
import { userEvent } from "@testing-library/react-native";
import { type Href, router, Tabs } from "expo-router";
import { act, renderRouter, screen } from "expo-router/testing-library";

const user = userEvent.setup();

let mockAuthenticated = false;

jest.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ isAuthenticated: mockAuthenticated }),
}));

async function renderProfileTab() {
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
      "(tabs)/(profile-stack)/settings": settingsRoute,
      "(tabs)/(profile-stack)/profile-page": () => <SettingsMenu />,
    },
    { initialUrl: "/" },
  );
  await act(async () => router.navigate("/(tabs)/(profile-stack)" as Href));
  await settle();
  return app;
}

const ROWS: [string, string][] = [
  ["Tema", "theme"],
  ["Integritet", "privacy"],
  ["Om Stigvidd", "about"],
];

it.each(ROWS)("signed in, opens %s from the profile and goes back to it", async (label, screenName) => {
  mockAuthenticated = true;
  const app = await renderProfileTab();

  await user.press(screen.getByText(label));
  await settle();
  expect(app.getPathname()).toBe(`/${screenName}`);
  expect(screen.getByText(screenName)).toBeOnTheScreen();

  await act(async () => router.back());
  expect(app.getPathname()).toBe("/profile-page");
});

it.each(ROWS)("signed out, opens %s from the settings and goes back the same way", async (label, screenName) => {
  mockAuthenticated = false;
  const app = await renderProfileTab();
  await act(async () => router.navigate("/(tabs)/(profile-stack)/settings"));
  await settle();

  await user.press(screen.getByText(label));
  await settle();
  expect(app.getPathname()).toBe(`/${screenName}`);
  expect(screen.getByText(screenName)).toBeOnTheScreen();

  await act(async () => router.back());
  expect(app.getPathname()).toBe("/settings");
  await act(async () => router.back());
  expect(app.getPathname()).toBe("/login");
});
