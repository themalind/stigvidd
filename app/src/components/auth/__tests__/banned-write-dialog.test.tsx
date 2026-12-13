// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { ApiError } from "@/api/core/api-error";
import { getStigViddUser } from "@/api/users";
import { userAtom } from "@/atoms/auth-atoms";
import { BannedWriteDialog } from "@/components/auth/banned-write-dialog";
import sv from "@/i18n/locales/sv.json";
import { settle } from "@/test/flush";
import { renderWithProviders } from "@/test/render";
import { useMutation } from "@tanstack/react-query";
import { screen, userEvent, waitFor } from "@testing-library/react-native";
import { Linking, Pressable, Text } from "react-native";

const user = userEvent.setup();

jest.mock("@/api/users");

const mockGetUser = jest.mocked(getStigViddUser);

const SIGNED_IN = { id: "subject-1", email: "a@b.se", username: "a" };

function FailingWrite({ error }: { error: Error }) {
  const mutation = useMutation({ mutationFn: () => Promise.reject(error) });
  return (
    <Pressable accessibilityRole="button" onPress={() => mutation.mutate()}>
      <Text>{mutation.isError ? "failed" : "write"}</Text>
    </Pressable>
  );
}

async function show(error: Error, signedIn = true) {
  await renderWithProviders(
    <>
      <FailingWrite error={error} />
      <BannedWriteDialog />
    </>,
    { initialAtoms: signedIn ? [[userAtom, SIGNED_IN]] : [] },
  );
  await user.press(screen.getByRole("button", { name: "write" }));
  await screen.findByText("failed");
}

function profile(bannedAt: string | null) {
  return { identifier: "u1", nickName: "a", email: "a@b.se", bannedAt, myWishList: [], myFavorites: [] };
}

beforeEach(() => {
  mockGetUser.mockReset();
});

it("names the ban when a write is refused and the profile now says banned", async () => {
  mockGetUser.mockResolvedValue(profile("2026-09-25T10:00:00Z"));

  await show(new ApiError("refused", 403));
  expect(await screen.findByText(sv.ban.title)).toBeOnTheScreen();
  expect(screen.getAllByText(sv.common.ok)).toHaveLength(1);
});

it("opens a mail to the contact address from the dialog", async () => {
  const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  mockGetUser.mockResolvedValue(profile("2026-09-25T10:00:00Z"));

  await show(new ApiError("refused", 403));
  await screen.findByText(sv.about.contactEmail);
  await user.press(screen.getByText(sv.about.contactEmail));

  expect(openURL).toHaveBeenCalledWith("mailto:info@stigvidd.se");
  openURL.mockRestore();
});

it("stays quiet on a 403 that is not a ban", async () => {
  mockGetUser.mockResolvedValue(profile(null));

  await show(new ApiError("not yours", 403));
  await waitFor(() => expect(mockGetUser).toHaveBeenCalled());
  await settle();

  expect(screen.queryByText(sv.ban.title)).not.toBeOnTheScreen();
});

it("does not re-read the profile for a failure that is not a 403", async () => {
  await show(new ApiError("server error", 500));
  await settle();

  expect(mockGetUser).not.toHaveBeenCalled();
  expect(screen.queryByText(sv.ban.title)).not.toBeOnTheScreen();
});

it("does nothing for a signed-out reader", async () => {
  await show(new ApiError("refused", 403), false);
  await settle();

  expect(mockGetUser).not.toHaveBeenCalled();
});
