// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { Achievements, AchievementSettings, TrailProgress } from "@/data/types";
import { send, sendForJson } from "./core/request";

// keep-comment: the caller's current lap of the trail; empty while achievements are off
export function getTrailProgress(trailIdentifier: string): Promise<TrailProgress> {
  return sendForJson({
    name: "getTrailProgress",
    path: `/achievements/trails/${trailIdentifier}/progress`,
    endpoint: "/achievements/trails/{param}/progress",
  });
}

// keep-comment: every badge, unlocked or with progress; empty while achievements are off
export function getAchievements(): Promise<Achievements> {
  return sendForJson({
    name: "getAchievements",
    path: "/achievements",
    endpoint: "/achievements",
  });
}

// keep-comment: unlocked badges not shown yet, oldest first
export function getUnseenAchievements(): Promise<Achievements> {
  return sendForJson({
    name: "getUnseenAchievements",
    path: "/achievements/unseen",
    endpoint: "/achievements/unseen",
  });
}

export async function markAchievementsSeen(keys: string[]): Promise<void> {
  await send({
    name: "markAchievementsSeen",
    method: "POST",
    path: "/achievements/seen",
    endpoint: "/achievements/seen",
    body: { keys },
  });
}

export function getAchievementSettings(): Promise<AchievementSettings> {
  return sendForJson({
    name: "getAchievementSettings",
    path: "/achievements/settings",
    endpoint: "/achievements/settings",
  });
}

// keep-comment: turning on counts the user's saved hikes on the server; turning off keeps everything
export function setAchievementsEnabled(enabled: boolean): Promise<AchievementSettings> {
  return sendForJson({
    name: "setAchievementsEnabled",
    method: "PUT",
    path: "/achievements/settings",
    endpoint: "/achievements/settings",
    body: { enabled },
  });
}

// keep-comment: leaves enabled out, so it never turns achievements on again after another phone turned them off
export function setShowSecretBadges(showSecret: boolean): Promise<AchievementSettings> {
  return sendForJson({
    name: "setShowSecretBadges",
    method: "PUT",
    path: "/achievements/settings",
    endpoint: "/achievements/settings",
    body: { showSecret },
  });
}

export async function deleteAllAchievements(): Promise<void> {
  await send({
    name: "deleteAllAchievements",
    method: "DELETE",
    path: "/achievements",
    endpoint: "/achievements",
  });
}
