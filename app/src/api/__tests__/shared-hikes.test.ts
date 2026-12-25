// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

// Paths, methods, tokens and error shapes live in the table in endpoint-contract.test.ts.
// This file asserts what each call hands back.

jest.mock("@/api/core/api-config", () => ({
  ...jest.requireActual("@/api/core/api-config"),
  BASE_URL: "http://test/api/v1",
}));

jest.mock("@/services/keycloak-auth");

jest.mock("@/services/logger");

import { mockFetch } from "@/test/fetch";
import { getValidAccessToken } from "@/services/keycloak-auth";
import { IncomingSharedHike, SharedHike } from "@/data/types";
import {
  acceptSharedHike,
  getIncomingSharedHike,
  getIncomingSharedHikes,
  getSharedHikes,
  rejectSharedHike,
  removeSharedHike,
  reshareHike,
} from "../shared-hikes";

const mockGetAccessToken = jest.mocked(getValidAccessToken);

const shared = { hikeIdentifier: "h1", hikeName: "Testpromenad" } as SharedHike;
const incoming = { hikeIdentifier: "h1", hikeName: "Testpromenad", sharedByName: "Anna" } as IncomingSharedHike;

beforeEach(() => {
  mockGetAccessToken.mockResolvedValue("bearer-token");
});

describe("what each call returns", () => {
  it("getSharedHikes returns the list as sent", async () => {
    mockFetch(200, [shared]);
    await expect(getSharedHikes()).resolves.toEqual([shared]);
  });

  it("getIncomingSharedHikes returns the list as sent", async () => {
    mockFetch(200, [incoming]);
    await expect(getIncomingSharedHikes()).resolves.toEqual([incoming]);
  });

  it("getIncomingSharedHike returns the single hike as sent", async () => {
    mockFetch(200, shared);
    await expect(getIncomingSharedHike("h1")).resolves.toEqual(shared);
  });

  it.each([
    ["reshareHike", () => reshareHike({ hikeIdentifier: "h1", reShareToNames: ["stigvandraren"] })],
    ["acceptSharedHike", () => acceptSharedHike("h1")],
    ["rejectSharedHike", () => rejectSharedHike("h1")],
    ["removeSharedHike", () => removeSharedHike("h1")],
  ])("%s reports success rather than a body", async (_name, call) => {
    mockFetch(200, { unexpected: true });
    await expect(call()).resolves.toEqual({ success: true });
  });
});
