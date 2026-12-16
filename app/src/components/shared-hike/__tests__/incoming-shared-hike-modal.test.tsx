// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { sharedHike } from "@/test/fixtures/hike";
import IncomingSharedHikeModal from "@/components/shared-hike/incoming-shared-hike-modal";
import { renderWithProviders } from "@/test/render";
import { screen, userEvent } from "@testing-library/react-native";

const user = userEvent.setup();

const onDismiss = jest.fn();
const onAccept = jest.fn();
const onReject = jest.fn();

function show(props: Partial<React.ComponentProps<typeof IncomingSharedHikeModal>> = {}) {
  return renderWithProviders(
    <IncomingSharedHikeModal
      visible
      sharedHike={sharedHike()}
      onDismiss={onDismiss}
      onAccept={onAccept}
      onReject={onReject}
      {...props}
    />,
  );
}

it("shows who shared the walk, when, and its figures", async () => {
  await show();

  expect(screen.getByText("Kvällspromenad")).toBeOnTheScreen();
  expect(screen.getByText("bertil")).toBeOnTheScreen();
  expect(screen.getByText("2026-05-04")).toBeOnTheScreen();
  expect(screen.getByText("4.2 km")).toBeOnTheScreen();
  expect(screen.getByText("01:30:00")).toBeOnTheScreen();
});

it("names a sharer who deleted their account as a deleted user", async () => {
  await show({ sharedHike: sharedHike({ sharedByName: null, sharedByIdentifier: null }) });

  expect(screen.getByText("Borttagen användare")).toBeOnTheScreen();
});

it("shows the info rows the walk carries", async () => {
  await show({ sharedHike: sharedHike({ gettingThere: "Buss 100 till vändplan" }) });

  expect(screen.getByText("Hitta hit")).toBeOnTheScreen();
  expect(screen.getByText("Buss 100 till vändplan")).toBeOnTheScreen();
  expect(screen.queryByText("Parkering")).not.toBeOnTheScreen();
});

it("waits with the spinner until the walk arrives, and says so when it cannot", async () => {
  const { rerender } = await show({ sharedHike: null, isLoading: true });
  expect(screen.queryByText("Kunde inte hämta promenaden, försök igen.")).not.toBeOnTheScreen();

  await rerender(
    <IncomingSharedHikeModal
      visible
      sharedHike={null}
      onDismiss={onDismiss}
      onAccept={onAccept}
      onReject={onReject}
      isError
    />,
  );
  expect(screen.getByText("Kunde inte hämta promenaden, försök igen.")).toBeOnTheScreen();
});

it("offers a decision, and nothing else", async () => {
  await show();

  expect(screen.getByText("Acceptera")).toBeOnTheScreen();
  expect(screen.getByText("Avvisa")).toBeOnTheScreen();
  expect(screen.queryByText("Dela")).not.toBeOnTheScreen();
  expect(screen.queryByText("Ta bort")).not.toBeOnTheScreen();
});

it("passes the decision on", async () => {
  await show();

  await user.press(screen.getByText("Acceptera"));
  await user.press(screen.getByText("Avvisa"));

  expect(onAccept).toHaveBeenCalledTimes(1);
  expect(onReject).toHaveBeenCalledTimes(1);
});

it("takes no second decision while the first is in flight", async () => {
  await show({ isPending: true });

  await user.press(screen.getByText("Acceptera"));
  await user.press(screen.getByText("Avvisa"));

  expect(onAccept).not.toHaveBeenCalled();
  expect(onReject).not.toHaveBeenCalled();
});

it("draws the route without offering the follow screen before it is accepted", async () => {
  await show();

  expect(screen.queryByLabelText("Visa kartvy")).not.toBeOnTheScreen();
  const layerIds = screen.queryAllByTestId("maplibre-Layer").map((node) => node.props.id);
  expect(layerIds.some((id: string) => id.startsWith("incoming-hike-share"))).toBe(true);
});
