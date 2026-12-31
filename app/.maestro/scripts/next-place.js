// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0

/* global output */

// Sets output.walk.place to the next place of the walk, once the phone has stood long enough at the last one.
// The app drops points that move faster than 7 m/s, and Maestro has no command that waits when the screen is off.
const STEP_MS = 5500;

while (new Date().getTime() < output.walk.movedAt + STEP_MS) {
  // Nothing to do but wait.
}
output.walk.place = output.walk.places[output.walk.next];
output.walk.next++;
output.walk.movedAt = new Date().getTime();
