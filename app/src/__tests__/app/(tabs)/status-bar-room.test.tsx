// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import * as homeLayout from "@/app/(tabs)/(home)/_layout";
import * as mapLayout from "@/app/(tabs)/(map)/_layout";
import * as profileLayout from "@/app/(tabs)/(profile-stack)/_layout";
import * as eventsLayout from "@/app/(tabs)/events/_layout";
import * as trailsLayout from "@/app/(tabs)/trails/_layout";
import { AppDefaultTheme } from "@/constants/theme";
import { settle } from "@/test/flush";
import { createProvidedRoot } from "@/test/navigation";
import { page } from "@/test/page";
import { onlineManager } from "@tanstack/react-query";
import { renderRouter, screen } from "expo-router/testing-library";
import { StyleSheet, type ViewStyle } from "react-native";

let mockAuthenticated = true;

jest.mock("@/components/auth/auth-provider", () => ({
  useAuth: () => ({ isAuthenticated: mockAuthenticated }),
}));

// The top inset the test providers give.
const STATUS_BAR = 47;

beforeEach(() => {
  mockAuthenticated = true;
});

type StackLayout = {
  default: () => React.ReactElement;
  unstable_settings: { anchor: string };
};

async function open(layout: StackLayout, name: string) {
  await renderRouter(
    {
      _layout: createProvidedRoot(),
      "tab/_layout": layout,
      // The router refuses a stack without its anchor screen.
      [`tab/${layout.unstable_settings.anchor}`]: page("anchor"),
      [`tab/${name}`]: page("content"),
    },
    { initialUrl: name === "index" ? "/tab" : `/tab/${name}` },
  );
  await settle();
}

// The style of the nearest view around the page that sets the room above it.
function contentStyle(): ViewStyle {
  let node = screen.getByText("content").parent;
  while (node) {
    const style = StyleSheet.flatten<ViewStyle>(node.props.style);
    if (style?.paddingTop !== undefined) return style;
    node = node.parent;
  }
  throw new Error("expected a view with room above the page");
}

it.each([
  ["trails", trailsLayout, "index"],
  ["events", eventsLayout, "index"],
  ["profile", profileLayout, "profile-page"],
  ["home stack's guide", homeLayout, "guide"],
  ["map stack's guide", mapLayout, "guide"],
])("keeps the %s screen below the status bar", async (_, layout, name) => {
  await open(layout, name);

  expect(contentStyle().paddingTop).toBe(STATUS_BAR);
});

it("carries the hero's colour up behind the status bar on the start page", async () => {
  await open(homeLayout, "index");

  expect(contentStyle()).toMatchObject({
    paddingTop: STATUS_BAR,
    backgroundColor: AppDefaultTheme.colors.surfaceVariant,
  });
});

it("lets the map run up behind the status bar", async () => {
  await open(mapLayout, "index");

  expect(contentStyle().paddingTop).toBe(0);
});

it("leaves the status bar on the login screen to the screen itself", async () => {
  mockAuthenticated = false;
  await open(profileLayout, "login");

  expect(contentStyle().paddingTop).toBe(0);
});

it("leaves no room offline, when the banner already clears the status bar", async () => {
  onlineManager.setOnline(false);
  await open(trailsLayout, "index");

  expect(contentStyle().paddingTop).toBe(0);
});
