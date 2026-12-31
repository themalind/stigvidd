// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { DEFAULT_NOTIFICATION_CHANNEL } from "@/constants/constants";
import i18n, { loadStoredLanguage } from "@/i18n";
import * as Notifications from "expo-notifications";
import { isAppVisible } from "./app-visibility";
import { logger } from "./logger";

const TRAIL_END_NOTIFICATION = "trail-end";

// keep-comment: for a phone in the pocket; with the app in view the celebration dialog says it
// keep-comment: no data.type: the return to the app opens the ended walk (useOpenActiveRecording), so the tap needs no route
export async function notifyTrailEnd(trailName: string): Promise<void> {
  if (isAppVisible()) return;
  try {
    // keep-comment: the Android task can run before the app has loaded the user's language
    await loadStoredLanguage();
    await Notifications.scheduleNotificationAsync({
      identifier: TRAIL_END_NOTIFICATION,
      content: {
        title: i18n.t("walkTrail.finishNotificationTitle"),
        body: i18n.t("walkTrail.finishText", { name: trailName }),
        sound: "default",
      },
      // keep-comment: at once, on the channel registerForPushNotificationsAsync creates
      trigger: { channelId: DEFAULT_NOTIFICATION_CHANNEL },
    });
  } catch (error) {
    logger.warn("Notifying about the trail's end failed", { errorMessage: String(error) });
  }
}

export async function dismissTrailEndNotification(): Promise<void> {
  try {
    await Notifications.dismissNotificationAsync(TRAIL_END_NOTIFICATION);
  } catch (error) {
    logger.warn("Dismissing the trail's end notification failed", { errorMessage: String(error) });
  }
}
