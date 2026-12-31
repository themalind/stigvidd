// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0

/* global output, MAESTRO_EMAIL, MAESTRO_PASSWORD, ACHIEVEMENTS */

// Turns the test account's achievements on or off. ACHIEVEMENTS is on or off. Needs staging-api.js to have run.
output.staging
  .signIn(MAESTRO_EMAIL, MAESTRO_PASSWORD)
  .update("/achievements/settings", { enabled: ACHIEVEMENTS === "on" });
