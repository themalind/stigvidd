// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0

/* global output, MAESTRO_EMAIL, MAESTRO_PASSWORD, MAESTRO_FRIEND_EMAIL, MAESTRO_FRIEND_PASSWORD */

// Removes what the flows make with the two test accounts: the friendship or block, the hike and its submission, the place
// in the event and the first account's own events. The second account's event stays for the next run, since the number of
// events an account may create in a day is limited, removed ones included.
// Sets output.friend (the nickname of the second account), output.hike, output.event and output.ownEvent (the names to use).
// Needs staging-api.js to have run.
const account = output.staging.signIn(MAESTRO_EMAIL, MAESTRO_PASSWORD);
const friend = output.staging.signIn(MAESTRO_FRIEND_EMAIL, MAESTRO_FRIEND_PASSWORD);
const { identifier, nickName } = friend.read("/users");
if (!identifier || !nickName) throw new Error("The second account has no profile");

output.friend = nickName;
output.hike = "Automatisk testpromenad på två konton";
output.event = "Automatiskt testevenemang på två konton";
output.ownEvent = "Automatiskt testevenemang från formuläret";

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

// An approved submission belongs to Stigvidd and cannot be withdrawn.
account
  .read("/hikesubmissions")
  .filter((submission) => submission.name === output.hike && submission.status !== "Approved")
  .forEach((submission) => account.remove("/hikesubmissions/" + submission.identifier));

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
// The first account has left the second one's event above, so what remains is its own.
account
  .read("/events/mine")
  .items.filter((event) => [output.event, output.ownEvent].includes(event.title))
  .forEach((event) => account.remove("/events/" + event.identifier));

if (account.read("/friends/blocks").some((person) => person.identifier === identifier)) {
  account.remove("/friends/blocks/" + identifier);
}
const connected =
  account.read("/friends").some((person) => person.identifier === identifier) ||
  account.read("/friends/requests/outgoing").some((request) => request.receiverIdentifier === identifier) ||
  account.read("/friends/requests/incoming").some((request) => request.requesterIdentifier === identifier);
if (connected) account.remove("/friends/" + identifier);
