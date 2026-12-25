// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

jest.mock("@/api/core/api-config", () => ({
  ...jest.requireActual("@/api/core/api-config"),
  BASE_URL: "http://test/api/v1",
}));

jest.mock("@/services/keycloak-auth");

jest.mock("@/services/logger");

import { mockFetch } from "@/test/fetch";
import { getValidAccessToken } from "@/services/keycloak-auth";
import { logger } from "@/services/logger";
import { getFriendProfile, searchUsers } from "../friends";

const mockGetAccessToken = jest.mocked(getValidAccessToken);

beforeEach(() => {
  mockGetAccessToken.mockResolvedValue("bearer-token");
});

describe("getFriendProfile", () => {
  it("rejects a 404 without logging it, since a stranger and a block both answer 404", async () => {
    mockFetch(404);
    await expect(getFriendProfile("id-anna")).rejects.toMatchObject({ status: 404 });
    expect(logger.error).not.toHaveBeenCalled();
  });

  it("logs any other failure", async () => {
    mockFetch(500);
    await expect(getFriendProfile("id-anna")).rejects.toMatchObject({ status: 500 });
    expect(logger.error).toHaveBeenCalledWith("getFriendProfile failed", expect.anything());
  });

  it("logs who answered a gateway error, so a proxy's 504 can be told from the API's", async () => {
    mockFetch(504, "not json", { server: "Caddy", via: "1.1 carrier-proxy" });

    await expect(getFriendProfile("id-anna")).rejects.toMatchObject({ status: 504 });

    expect(logger.error).toHaveBeenCalledWith(
      "getFriendProfile failed",
      expect.objectContaining({
        status: 504,
        server: "Caddy",
        via: "1.1 carrier-proxy",
        elapsedMs: expect.any(Number),
      }),
    );
  });

  it("logs a failure with no response (a network error) without status or server", async () => {
    jest.spyOn(global, "fetch").mockRejectedValue(new Error("Network request failed"));

    await expect(getFriendProfile("id-anna")).rejects.toThrow("Network request failed");

    const context = jest.mocked(logger.error).mock.calls[0]?.[1] as Record<string, unknown>;
    expect(context.status).toBeUndefined();
    expect(context.server).toBeUndefined();
    expect(context.elapsedMs).toEqual(expect.any(Number));
  });
});

describe("searchUsers", () => {
  it("returns empty array when status is 404", async () => {
    mockFetch(404);
    const result = await searchUsers("ghost");
    expect(result).toEqual([]);
  });

  it("returns the list of matching users", async () => {
    const matches = [
      { userIdentifier: "uid-1", nickName: "alice" },
      { userIdentifier: "uid-2", nickName: "alicia" },
    ];
    mockFetch(200, matches);
    const result = await searchUsers("ali");
    expect(result).toEqual(matches);
  });

  it("calls the search endpoint with the query URL-encoded", async () => {
    mockFetch(200, []);
    await searchUsers("a b&c");
    expect(fetch).toHaveBeenCalledWith(
      "http://test/api/v1/users/search?username=a%20b%26c",
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("throws on other error statuses", async () => {
    mockFetch(500);
    await expect(searchUsers("alice")).rejects.toMatchObject({ status: 500 });
  });

  it("throws when there is no auth token", async () => {
    mockGetAccessToken.mockResolvedValue(null);
    await expect(searchUsers("alice")).rejects.toThrow("User not authenticated");
  });
});
