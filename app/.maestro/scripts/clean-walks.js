// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0

/* global output, MAESTRO_EMAIL, MAESTRO_PASSWORD */

// Removes the walks the flows save under the walked trail's name. Needs staging-api.js and prepare-walk.js to have run.
const account = output.staging.signIn(MAESTRO_EMAIL, MAESTRO_PASSWORD);
account
  .read("/hikes")
  .filter((hike) => hike.name === output.walk.name)
  .forEach((hike) => account.remove("/hikes/" + hike.identifier));
