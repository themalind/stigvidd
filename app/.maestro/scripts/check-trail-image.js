// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0

/* global output, MAESTRO_EMAIL, MAESTRO_PASSWORD, KIND */

// Fails unless what the test account has saved on output.trail has one image that can be fetched.
// KIND is review or obstacles. Needs staging-api.js to have run.
const account = output.staging.signIn(MAESTRO_EMAIL, MAESTRO_PASSWORD);

if (KIND === "review") {
  output.staging.checkImage(account.read("/reviews/trail/" + output.trail.identifier + "/mine/review").reviewImages);
} else if (KIND === "obstacles") {
  output.staging.checkImage(output.staging.ownObstacles(account)[0]?.images);
} else {
  throw new Error("Unknown KIND: " + KIND);
}
