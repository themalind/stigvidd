// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0

/* global json, output, MAESTRO_EMAIL, MAESTRO_PASSWORD, MAESTRO_FRIEND_EMAIL, MAESTRO_FRIEND_PASSWORD, STEP */

// Does one STEP through the API as the second account, except create-hike, create-own-event and check-hike-image, which
// act as the first, and become-friends and join-event, which need both. create-own-event sets output.ownEventIdentifier.
// Fails when there is nothing to accept. Needs clean-accounts.yaml to have run.
const account = output.staging.signIn(MAESTRO_EMAIL, MAESTRO_PASSWORD);
const friend = output.staging.signIn(MAESTRO_FRIEND_EMAIL, MAESTRO_FRIEND_PASSWORD);
const { identifier, nickName } = account.read("/users");

const acceptFriendRequest = () => friend.update("/friends/requests/accept/" + identifier);

function becomeFriends() {
  account.create("/friends/requests", { receiverNickName: output.friend });
  acceptFriendRequest();
}

function createHike(user) {
  // The length is in metres and the duration in milliseconds.
  const created = user.create("/hikes", {
    name: output.hike,
    hikeLength: 1200,
    duration: 900000,
    coordinates: JSON.stringify([
      { latitude: 57.721, longitude: 12.94 },
      { latitude: 57.724, longitude: 12.945 },
      { latitude: 57.727, longitude: 12.943 },
    ]),
  });
  return json(created.body).identifier;
}

const findEvent = () =>
  friend.read("/events/mine").items.find((event) => event.title === output.event && event.status === "Published");

// Private, so nobody else on staging sees it.
function createEvent(user, title) {
  const created = user.create("/events", {
    title,
    description: "Används av ett automatiskt test",
    visibility: "Private",
    startsAt: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000).toISOString(),
    meetingPointLatitude: 57.721,
    meetingPointLongitude: 12.94,
    meetingPointName: "Testplatsen",
  });
  return json(created.body);
}

function inviteToEvent() {
  const event = findEvent() ?? createEvent(friend, output.event);
  friend.create("/events/" + event.identifier + "/invite", { nickNames: [nickName] });
  return event.identifier;
}

function hasJoinedEvent() {
  const event = findEvent();
  if (!event) throw new Error("The second account has no event called " + output.event);
  const { participants } = friend.read("/events/" + event.identifier + "/participants");
  return participants.some((participant) => participant.userIdentifier === identifier);
}

const steps = {
  "ask-to-be-friends": () => friend.create("/friends/requests", { receiverNickName: nickName }),
  "accept-friend-request": acceptFriendRequest,
  "become-friends": becomeFriends,
  "create-hike": () => createHike(account),
  "create-own-event": () => {
    output.ownEventIdentifier = createEvent(account, output.ownEvent).identifier;
  },
  "share-hike": () => {
    becomeFriends();
    friend.create("/hikeshares/share", { hikeIdentifier: createHike(friend), sharedWithNames: [nickName] });
  },
  "accept-hike": () => {
    const shared = friend.read("/hikesharerecipient/incoming").find((hike) => hike.hikeName === output.hike);
    if (!shared) throw new Error("The second account got no hike called " + output.hike);
    friend.update("/hikesharerecipient/accept/" + shared.hikeIdentifier);
  },
  "invite-to-event": inviteToEvent,
  "join-event": () => account.create("/events/invitations/" + inviteToEvent() + "/accept", {}),
  "check-hike-image": () => {
    const hike = account.read("/hikes").find((saved) => saved.name === output.hike);
    output.staging.checkImage(hike?.images);
  },
  "check-event-participant": () => {
    if (!hasJoinedEvent()) throw new Error("The first account has not joined");
  },
  "check-left-event": () => {
    if (hasJoinedEvent()) throw new Error("The first account is still in the event");
  },
};

if (!steps[STEP]) throw new Error("Unknown STEP: " + STEP);
steps[STEP]();
