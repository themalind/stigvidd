// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { ApiError } from "@/api/core/api-error";
import { useAuth } from "@/components/auth/auth-provider";
import ErrorView from "@/components/status/error-view";
import sv from "@/i18n/locales/sv.json";
import { SessionUnavailableError } from "@/services/keycloak-auth";
import { TimeoutError } from "@/services/with-timeout";
import { renderWithProviders } from "@/test/render";
import { onlineManager } from "@tanstack/react-query";
import { screen, userEvent } from "@testing-library/react-native";

const user = userEvent.setup();

jest.mock("@/components/auth/auth-provider", () => ({ useAuth: jest.fn() }));

const mockUseAuth = jest.mocked(useAuth);
const mockLogout = jest.fn();

function signedIn(isAuthenticated: boolean) {
  mockUseAuth.mockReturnValue({ isAuthenticated, logout: mockLogout } as unknown as ReturnType<typeof useAuth>);
}

beforeEach(() => {
  mockLogout.mockReset().mockResolvedValue(undefined);
});

it("offers a way back to the login when the API refuses a signed-in user", async () => {
  signedIn(true);
  await renderWithProviders(<ErrorView error={new ApiError("expired", 401)} />);

  await user.press(screen.getByText(sv.error["401"].relogin));

  expect(mockLogout).toHaveBeenCalledTimes(1);
});

it("does not offer it to a reader who is already signed out", async () => {
  signedIn(false);
  await renderWithProviders(<ErrorView error={new ApiError("expired", 401)} />);

  expect(screen.queryByText(sv.error["401"].relogin)).not.toBeOnTheScreen();
});

it("does not offer it for other failures", async () => {
  signedIn(true);
  await renderWithProviders(<ErrorView error={new ApiError("nope", 404)} />);

  expect(screen.queryByText(sv.error["401"].relogin)).not.toBeOnTheScreen();
});

it("shows an unreachable Keycloak as a connection problem, not as signed out", async () => {
  signedIn(true);
  await renderWithProviders(<ErrorView error={new SessionUnavailableError()} />);

  expect(screen.getByText(sv.error.connection.title)).toBeOnTheScreen();
  expect(screen.queryByText(sv.error["401"].title)).not.toBeOnTheScreen();
});

describe("online", () => {
  it.each([
    ["expo/fetch's network failure", new Error("fetch failed: The Internet connection appears to be offline.")],
    ["React Native's network failure", new TypeError("Network request failed")],
    ["a request that timed out", new TimeoutError("API request timed out")],
  ])("names %s as a connection problem", async (_, error) => {
    signedIn(true);
    await renderWithProviders(<ErrorView error={error} />);

    expect(screen.getByText(sv.error.connection.title)).toBeOnTheScreen();
    expect(screen.getByText(sv.error.connection.message)).toBeOnTheScreen();
  });

  it.each([
    ["a crash in the app", new TypeError("Cannot read property 'name' of undefined")],
    ["an unexpected answer", new ApiError("conflict", 409)],
    ["something that is not an Error", "boom"],
  ])("does not blame the connection for %s", async (_, error) => {
    signedIn(true);
    await renderWithProviders(<ErrorView error={error} />);

    expect(screen.getByText(sv.error.default.title)).toBeOnTheScreen();
    expect(screen.getByText(sv.error.default.message)).toBeOnTheScreen();
    expect(screen.queryByText(sv.error.connection.message)).not.toBeOnTheScreen();
  });

  it("asks the reader to wait when the API is rate limiting", async () => {
    signedIn(true);
    await renderWithProviders(<ErrorView error={new ApiError("slow down", 429)} />);

    expect(screen.getByText(sv.error["429"].title)).toBeOnTheScreen();
  });

  it.each([500, 502, 503, 504])("calls a %i a server error", async (status) => {
    signedIn(true);
    await renderWithProviders(<ErrorView error={new ApiError("down", status)} />);

    expect(screen.getByText(sv.error["500"].title)).toBeOnTheScreen();
  });
});

describe("offline", () => {
  it("names the missing connection instead of a generic failure", async () => {
    signedIn(true);
    onlineManager.setOnline(false);
    await renderWithProviders(<ErrorView error={new TypeError("Network request failed")} />);

    expect(screen.getByText(sv.error.offline.title)).toBeOnTheScreen();
    expect(screen.getByText(sv.error.offline.message)).toBeOnTheScreen();
    expect(screen.queryByText(sv.error.default.title)).not.toBeOnTheScreen();
  });

  it("does not promise that reconnecting fixes a crash", async () => {
    signedIn(true);
    onlineManager.setOnline(false);
    await renderWithProviders(<ErrorView error={new TypeError("Cannot read property 'name' of undefined")} crashed />);

    expect(screen.getByText(sv.error.default.title)).toBeOnTheScreen();
    expect(screen.queryByText(sv.error.offline.title)).not.toBeOnTheScreen();
  });

  it("still names a server answer for what it is", async () => {
    signedIn(true);
    onlineManager.setOnline(false);
    await renderWithProviders(<ErrorView error={new ApiError("nope", 404)} />);

    expect(screen.getByText(sv.error["404"].title)).toBeOnTheScreen();
  });
});
