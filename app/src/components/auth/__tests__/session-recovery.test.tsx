// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { ApiError } from "@/api/core/api-error";
import { userAtom } from "@/atoms/auth-atoms";
import { SessionRecovery } from "@/components/auth/session-recovery";
import { handleUnauthorized } from "@/services/keycloak-auth";
import { settle } from "@/test/flush";
import { renderWithProviders } from "@/test/render";
import { useMutation, useQuery } from "@tanstack/react-query";
import { screen, userEvent, waitFor } from "@testing-library/react-native";
import { Pressable, Text } from "react-native";

const user = userEvent.setup();

jest.mock("@/services/keycloak-auth", () => ({
  ...jest.requireActual("@/services/keycloak-auth"),
  handleUnauthorized: jest.fn(),
}));

const mockHandleUnauthorized = jest.mocked(handleUnauthorized);

const SIGNED_IN = { id: "subject-1", email: "a@b.se", username: "a" };

function Profile({ load }: { load: () => Promise<string> }) {
  const { data, isError } = useQuery({ queryKey: ["profile"], queryFn: load });
  return <Text>{data ?? (isError ? "failed" : "loading")}</Text>;
}

function Save({ error }: { error: Error }) {
  const mutation = useMutation({ mutationFn: () => Promise.reject(error) });
  return (
    <Pressable accessibilityRole="button" onPress={() => mutation.mutate()}>
      <Text>{mutation.isError ? "save failed" : "save"}</Text>
    </Pressable>
  );
}

async function renderProfile(load: () => Promise<string>, signedIn = true) {
  await renderWithProviders(
    <>
      <Profile load={load} />
      <SessionRecovery />
    </>,
    { initialAtoms: signedIn ? [[userAtom, SIGNED_IN]] : [] },
  );
}

beforeEach(() => {
  mockHandleUnauthorized.mockReset();
});

it("refetches after a 401 once the forced refresh succeeds", async () => {
  mockHandleUnauthorized.mockResolvedValue("refreshed");
  const load = jest.fn().mockRejectedValueOnce(new ApiError("expired", 401)).mockResolvedValue("Alice");

  await renderProfile(load);
  await screen.findByText("Alice");

  expect(mockHandleUnauthorized).toHaveBeenCalledTimes(1);
  expect(load).toHaveBeenCalledTimes(2);
});

it("leaves the failed query alone when Keycloak cannot be reached", async () => {
  mockHandleUnauthorized.mockResolvedValue("unavailable");
  const load = jest.fn().mockRejectedValue(new ApiError("expired", 401));

  await renderProfile(load);
  await screen.findByText("failed");
  await settle();

  expect(mockHandleUnauthorized).toHaveBeenCalledTimes(1);
  expect(screen.getByText("failed")).toBeOnTheScreen();
  expect(load).toHaveBeenCalledTimes(1);
});

it("ignores failures that are not a 401", async () => {
  await renderProfile(jest.fn().mockRejectedValue(new ApiError("server error", 500)));
  await screen.findByText("failed");
  await settle();

  expect(mockHandleUnauthorized).not.toHaveBeenCalled();
});

it("does nothing for a signed-out reader", async () => {
  await renderProfile(jest.fn().mockRejectedValue(new ApiError("expired", 401)), false);
  await screen.findByText("failed");
  await settle();

  expect(mockHandleUnauthorized).not.toHaveBeenCalled();
});

it("reacts to a 401 from a mutation as well", async () => {
  mockHandleUnauthorized.mockResolvedValue("unavailable");
  await renderWithProviders(
    <>
      <Save error={new ApiError("expired", 401)} />
      <SessionRecovery />
    </>,
    { initialAtoms: [[userAtom, SIGNED_IN]] },
  );

  await user.press(screen.getByRole("button", { name: "save" }));
  await waitFor(() => expect(mockHandleUnauthorized).toHaveBeenCalled());

  expect(mockHandleUnauthorized).toHaveBeenCalledTimes(1);
});
