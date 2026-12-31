// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0

/* global output, MAESTRO_EMAIL, MAESTRO_PASSWORD */

// Sets output.walk: the short loop to walk, its places about 30 metres apart, and the next place to go to.
// Needs staging-api.js to have run.
const STEP_METRES = 30;

const account = output.staging.signIn(MAESTRO_EMAIL, MAESTRO_PASSWORD);

function metresBetween(a, b) {
  const radians = Math.PI / 180;
  const x = (b.longitude - a.longitude) * radians * Math.cos(a.latitude * radians);
  const y = (b.latitude - a.latitude) * radians;
  return 6371000 * Math.sqrt(x * x + y * y);
}

const walk = { identifier: "84cbb3c6-e02a-48e2-9b26-12483e4ee9ec", name: "Boråstorpet" };
const points = JSON.parse(account.read("/trails/" + walk.identifier + "/coordinates").coordinates);

const places = [points[0]];
let metres = 0;
for (let i = 1; i < points.length; i++) {
  metres += metresBetween(points[i - 1], points[i]);
  if (metres >= STEP_METRES || i === points.length - 1) {
    places.push(points[i]);
    metres = 0;
  }
}

output.walk = { ...walk, places, next: 1, place: places[0], movedAt: 0 };
