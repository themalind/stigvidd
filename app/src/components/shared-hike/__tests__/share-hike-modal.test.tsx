// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { getFriends } from "@/api/friends";
import ShareHikeModal from "@/components/shared-hike/share-hike-modal";
import { MAX_SHARE_RECIPIENTS } from "@/constants/constants";
import { FriendResponse } from "@/data/types";
import { settle } from "@/test/flush";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent, waitFor } from "@testing-library/react-native";

const user = userEvent.setup();

const mockGetFriends = jest.mocked(getFriends);

jest.mock("@/api/friends");

const mockNavigate = jest.fn();
jest.mock("expo-router", () => ({ router: { navigate: (...args: unknown[]) => mockNavigate(...args) } }));

// A plain atom carries the nickname, which is what the friend list filters the sharer out by.
jest.mock("@/atoms/user-atoms", () => {
  const { atom } = jest.requireActual("jotai");
  return { stigviddUserAtom: atom({ data: { nickName: "jag" } }) };
});

const onShare = jest.fn();
const onDismiss = jest.fn();

function friend(nickName: string): FriendResponse {
  return { identifier: `id-${nickName}`, nickName };
}

function show(props: Partial<React.ComponentProps<typeof ShareHikeModal>> = {}) {
  return renderWithProviders(<ShareHikeModal visible onDismiss={onDismiss} onShare={onShare} {...props} />);
}

// The step changes once the form has been validated.
async function goToFriends() {
  await user.press(screen.getByText("Nästa"));
  await waitFor(() => expect(screen.queryByText("Nästa")).not.toBeOnTheScreen());
}

beforeEach(() => {
  mockGetFriends.mockResolvedValue([friend("bertil"), friend("cissi")]);
});

it("opens on the form, not on the friend list", async () => {
  await show();

  expect(screen.getByText("Dela med en vän")).toBeOnTheScreen();
  expect(screen.getByText("Nästa")).toBeOnTheScreen();
  expect(screen.queryByText("bertil")).not.toBeOnTheScreen();
});

it("goes on to the friends and back again", async () => {
  await show();

  await goToFriends();
  await expect(screen.findByText("bertil")).resolves.toBeTruthy();

  await user.press(screen.getByText("Tillbaka"));
  expect(screen.getByText("Nästa")).toBeOnTheScreen();
});

// The limits mirror the backend validator, so an over-long share never reaches the friend list.
it("keeps an over-long field on the form", async () => {
  await show();

  await user.paste(screen.getByLabelText("Hitta hit (valfritt)"), "x".repeat(201));
  await user.press(screen.getByText("Nästa"));

  await expect(screen.findByText("Max 200 tecken")).resolves.toBeTruthy();
  expect(screen.getByText("Nästa")).toBeOnTheScreen();
});

it("allows a description up to its own, larger limit", async () => {
  await show();

  await user.paste(screen.getByLabelText("Beskrivning (valfritt)"), "x".repeat(500));
  await goToFriends();

  expect(screen.queryByText("Max 500 tecken")).not.toBeOnTheScreen();
});

it("shares with the friend that was ticked, carrying what the form said", async () => {
  await show();

  await user.type(screen.getByLabelText("Parkering (valfritt)"), "Grusplan vid vändplatsen");
  await user.press(screen.getByText("Tillåt att mottagaren delar vidare till sina vänner"));
  await goToFriends();

  await user.press(await screen.findByText("cissi"));
  await user.press(screen.getByText("Dela med 1 vän"));

  expect(onShare).toHaveBeenCalledWith(
    ["cissi"],
    expect.objectContaining({ parkingInfo: "Grusplan vid vändplatsen", allowResharing: true }),
  );
});

it("shares with every friend ticked, and not one ticked off again", async () => {
  mockGetFriends.mockResolvedValue([friend("bertil"), friend("cissi"), friend("dora")]);
  await show();

  await goToFriends();
  await user.press(await screen.findByText("bertil"));
  await user.press(screen.getByText("cissi"));
  await user.press(screen.getByText("dora"));
  await user.press(screen.getByText("cissi"));
  await user.press(screen.getByText("Dela med 2 vänner"));

  expect(onShare).toHaveBeenCalledTimes(1);
  expect(onShare).toHaveBeenCalledWith(["bertil", "dora"], expect.anything());
});

it("stops ticking at the recipient limit and says why", async () => {
  const names = Array.from({ length: MAX_SHARE_RECIPIENTS + 1 }, (_, i) => `vän${i}`);
  const oneBelowLimit = MAX_SHARE_RECIPIENTS - 1;
  mockGetFriends.mockResolvedValue(names.map(friend));
  await show({ preselectedNickNames: names.slice(0, oneBelowLimit) });

  await goToFriends();
  await screen.findByText("vän0");
  expect(screen.queryByText(/högst/)).not.toBeOnTheScreen();
  for (const name of names.slice(oneBelowLimit)) {
    await user.press(screen.getByText(name));
  }
  await user.press(screen.getByText(`Dela med ${MAX_SHARE_RECIPIENTS} vänner`));

  expect(screen.getByText(`Du kan dela med högst ${MAX_SHARE_RECIPIENTS} vänner åt gången.`)).toBeOnTheScreen();
  expect(onShare).toHaveBeenCalledWith(names.slice(0, MAX_SHARE_RECIPIENTS), expect.anything());
});

it("shares with no one until someone is ticked", async () => {
  await show();

  await goToFriends();
  await screen.findByText("bertil");
  await user.press(screen.getByText("Välj vänner"));

  expect(onShare).not.toHaveBeenCalled();
});

// Sharing is a write. A second tap while the first is in flight would send it twice.
it("takes no ticks or second share while a share is in flight", async () => {
  await show({ isPending: true });

  await goToFriends();
  await user.press(await screen.findByText("bertil"));

  expect(screen.queryByText("Dela med 1 vän")).not.toBeOnTheScreen();
  expect(onShare).not.toHaveBeenCalled();
});

// You cannot share with yourself.
it("leaves out the sharer", async () => {
  mockGetFriends.mockResolvedValue([friend("jag"), friend("bertil")]);
  await show();

  await goToFriends();

  await expect(screen.findByText("bertil")).resolves.toBeTruthy();
  expect(screen.queryByText("jag")).not.toBeOnTheScreen();
});

it("leads to the friends instead of the form when there is no one to share with", async () => {
  mockGetFriends.mockResolvedValue([]);
  await show();

  expect(await screen.findByText("Du har inga vänner att dela med än")).toBeOnTheScreen();
  expect(screen.queryByText("Nästa")).not.toBeOnTheScreen();

  await user.press(screen.getByRole("button", { name: "Mina vänner" }));
  expect(onDismiss).toHaveBeenCalled();
  expect(mockNavigate).toHaveBeenCalledWith("/(tabs)/(profile-stack)/user/friends", { withAnchor: true });
});

it("keeps the form when the friends could not be fetched", async () => {
  mockGetFriends.mockRejectedValue(new Error("offline"));
  await show();
  await settle();

  expect(screen.getByText("Nästa")).toBeOnTheScreen();
  expect(screen.queryByTestId("empty-state-hint")).not.toBeOnTheScreen();
});

// Reopening the modal starts at the form, not the friend list of the walk just closed.
it("returns to the form when it is closed", async () => {
  const { rerender } = await show();

  await goToFriends();
  await user.press(screen.getByLabelText("Stäng"));
  await waitFor(() => expect(onDismiss).toHaveBeenCalled());

  await rerender(<ShareHikeModal visible onDismiss={onDismiss} onShare={onShare} />);
  expect(screen.getByText("Nästa")).toBeOnTheScreen();
});

it("lets the next button fill the width", async () => {
  await show();

  expect(screen.getByTestId("share-hike-next-container-outer-layer").parent).not.toHaveStyle({ alignItems: "center" });
});
