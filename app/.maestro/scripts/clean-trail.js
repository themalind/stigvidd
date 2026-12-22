// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0

/* global output, MAESTRO_EMAIL, MAESTRO_PASSWORD, KIND */

// Removes what the test account has saved on output.trail. Needs staging-api.js to have run.
// KIND is favorites, wishlist, review or obstacles.
const account = output.staging.signIn(MAESTRO_EMAIL, MAESTRO_PASSWORD);

if (KIND === "favorites" || KIND === "wishlist") {
  const saved = account.read("/users/" + KIND).some((trail) => trail.identifier === output.trail.identifier);
  if (saved) account.remove("/users/" + KIND + "/" + output.trail.identifier);
} else if (KIND === "review") {
  if (account.read("/reviews/trail/" + output.trail.identifier + "/mine") === true) {
    account.remove("/reviews/" + account.read("/reviews/trail/" + output.trail.identifier + "/mine/review").identifier);
  }
} else if (KIND === "obstacles") {
  const { identifier } = account.read("/users");
  if (!identifier) throw new Error("The account has no identifier");
  account
    .read("/trailobstacles/trail/" + output.trail.identifier)
    .filter((obstacle) => obstacle.userIdentifier === identifier)
    .forEach((obstacle) => account.remove("/trailobstacles/" + obstacle.identifier));
} else {
  throw new Error("Unknown KIND: " + KIND);
}
