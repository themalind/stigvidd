// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { TrailEnd, TrailGoal } from "@/utils/geo/trail-end";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { logger } from "./logger";

export const TRAIL_GOAL_KEY = "@stigvidd_trail_goal";

// keep-comment: it remembers what it has measured, so each point costs only the pieces around it; a new process starts over from storage
let current: TrailEnd | null = null;

// keep-comment: stored, since the Android task can run in a process where no screen has loaded the trail
export async function saveTrailGoal(goal: TrailGoal): Promise<void> {
  await AsyncStorage.setItem(TRAIL_GOAL_KEY, JSON.stringify(goal));
  current = new TrailEnd(goal);
}

export async function clearTrailGoal(): Promise<void> {
  await AsyncStorage.removeItem(TRAIL_GOAL_KEY);
  current = null;
}

// keep-comment: null without a stored goal for the trail; a failed read costs the automatic stop, never the points being recorded
export async function readTrailEnd(trailIdentifier: string): Promise<TrailEnd | null> {
  if (current?.trailIdentifier === trailIdentifier) return current;
  try {
    const before = current;
    const stored = await AsyncStorage.getItem(TRAIL_GOAL_KEY);
    // keep-comment: a goal saved during the read is newer than what was read
    if (current !== before) return await readTrailEnd(trailIdentifier);
    if (!stored) return null;
    const goal = JSON.parse(stored) as TrailGoal;
    if (goal.trailIdentifier !== trailIdentifier) return null;
    current = new TrailEnd(goal);
    return current;
  } catch (error) {
    logger.warn("Reading the walked trail's goal failed", { errorMessage: String(error) });
    return null;
  }
}
