// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0

/* global output, MAESTRO_EMAIL, MAESTRO_PASSWORD, MAESTRO_FRIEND_EMAIL, MAESTRO_FRIEND_PASSWORD */

// Removes what the flows make between the two test accounts: the friendship, the hike and the place in the event.
// The event itself stays, since an account may only create three a day, removed ones included.
// Sets output.friend (the nickname of the second account), output.hike and output.event (the names to use).
// Needs staging-api.js to have run.
const account = output.staging.signIn(MAESTRO_EMAIL, MAESTRO_PASSWORD);
const friend = output.staging.signIn(MAESTRO_FRIEND_EMAIL, MAESTRO_FRIEND_PASSWORD);
const { identifier, nickName } = friend.read("/users");
if (!identifier || !nickName) throw new Error("The second account has no profile");

output.friend = nickName;
output.hike = "Automatisk testpromenad på två konton";
output.event = "Automatiskt testevenemang på två konton";

for (const user of [account, friend]) {
  user
    .read("/hikesharerecipient/incoming")
    .filter((hike) => hike.hikeName === output.hike)
    .forEach((hike) => user.remove("/hikesharerecipient/reject/" + hike.hikeIdentifier));
  user
    .read("/hikesharerecipient")
    .filter((hike) => hike.hikeName === output.hike)
    .forEach((hike) => user.remove("/hikesharerecipient/" + hike.hikeIdentifier));
  user
    .read("/hikes")
    .filter((hike) => hike.name === output.hike)
    .forEach((hike) => user.remove("/hikes/" + hike.identifier));
}

const accountIdentifier = account.read("/users").identifier;
if (!accountIdentifier) throw new Error("The first account has no profile");
account
  .read("/events/invitations")
  .filter((invitation) => invitation.event.title === output.event)
  .forEach((invitation) => account.remove("/events/invitations/" + invitation.event.identifier));
friend
  .read("/events/mine")
  .items.filter((event) => event.title === output.event && event.status === "Published")
  .forEach((event) => friend.remove("/events/" + event.identifier + "/participants/" + accountIdentifier));

const connected =
  account.read("/friends").some((person) => person.identifier === identifier) ||
  account.read("/friends/requests/outgoing").some((request) => request.receiverIdentifier === identifier) ||
  account.read("/friends/requests/incoming").some((request) => request.requesterIdentifier === identifier);
if (connected) account.remove("/friends/" + identifier);
