// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import i18n, { LANGUAGE_STORAGE_KEY } from "@/i18n";
import { logger } from "@/services/logger";
import { dismissTrailEndNotification, notifyTrailEnd } from "@/services/trail-end-notification";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { dismissNotificationAsync, scheduleNotificationAsync } from "expo-notifications";
import { AppState, AppStateStatus } from "react-native";

jest.mock("expo-notifications");

const mockNotify = jest.mocked(scheduleNotificationAsync);
const mockDismiss = jest.mocked(dismissNotificationAsync);

function appIs(state: AppStateStatus) {
  AppState.currentState = state;
}

beforeEach(async () => {
  appIs("background");
  await i18n.changeLanguage("sv");
});

it("names the trail, with sound, on the channel the app has made", async () => {
  await notifyTrailEnd("Rya åsar");

  expect(mockNotify).toHaveBeenCalledWith(
    expect.objectContaining({
      content: {
        title: "Yay! Du är framme",
        body: "Du har gått Rya åsar. Spara turen så räknar vi ihop den.",
        sound: "default",
      },
      trigger: { channelId: "default" },
    }),
  );
});

it("is written in the stored language, before the app itself has loaded it", async () => {
  await AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, "en");

  await notifyTrailEnd("Rya åsar");

  expect(mockNotify.mock.calls[0]?.[0].content.title).toBe("Yay! You made it");
});

it.each(["active", "inactive"] as const)("stays away while the app is in view, %s", async (state) => {
  appIs(state);

  await notifyTrailEnd("Rya åsar");

  expect(mockNotify).not.toHaveBeenCalled();
});

it("takes away the notification it showed", async () => {
  await notifyTrailEnd("Rya åsar");
  await dismissTrailEndNotification();

  expect(mockDismiss).toHaveBeenCalledWith(mockNotify.mock.calls[0]?.[0].identifier);
});

it("logs what it cannot show or take away, and never throws", async () => {
  const warn = jest.spyOn(logger, "warn").mockImplementation(() => {});
  mockNotify.mockRejectedValue(new Error("not allowed"));
  mockDismiss.mockRejectedValue(new Error("not allowed"));

  await notifyTrailEnd("Rya åsar");
  await dismissTrailEndNotification();

  expect(warn).toHaveBeenCalledTimes(2);
});
