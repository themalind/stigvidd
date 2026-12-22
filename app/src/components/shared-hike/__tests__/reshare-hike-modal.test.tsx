// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { getFriends } from "@/api/friends";
import ReshareHikeModal from "@/components/shared-hike/reshare-hike-modal";
import { renderWithProviders } from "@/test/render";
import { screen } from "@testing-library/react-native";

const mockGetFriends = jest.mocked(getFriends);

jest.mock("@/api/friends");

jest.mock("@/atoms/user-atoms", () => {
  const { atom } = jest.requireActual("jotai");
  return { stigviddUserAtom: atom({ data: { nickName: "jag" } }) };
});

function show() {
  return renderWithProviders(
    <ReshareHikeModal visible onDismiss={jest.fn()} onShare={jest.fn()} excludeNickNames={["bertil"]} />,
  );
}

it("leads to the friends when there are none", async () => {
  mockGetFriends.mockResolvedValue([]);
  await show();

  expect(await screen.findByText("Du har inga vänner att dela med än")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Mina vänner" })).toBeOnTheScreen();
  expect(screen.queryByText("Välj vänner")).not.toBeOnTheScreen();
});

it("says there is no one left when every friend already has the walk", async () => {
  mockGetFriends.mockResolvedValue([{ identifier: "id-bertil", nickName: "bertil" }]);
  await show();

  expect(await screen.findByText("Du har inga fler vänner att dela med.")).toBeOnTheScreen();
  expect(screen.queryByTestId("empty-state-hint")).not.toBeOnTheScreen();
});
