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

jest.mock("../users", () => ({
  getUserToken: jest.fn(),
}));

jest.mock("react-native-uuid", () => ({
  __esModule: true,
  default: { v4: () => "test-uuid" },
}));

// addTrail builds a FormData; provide a minimal stub so the test runs under Node.
class FormDataStub {
  append() {}
}
(global as unknown as { FormData: unknown }).FormData = FormDataStub;

import { mockFetch } from "@/test/fetch";
import { getUserToken } from "../users";
import { addTrail, getPopularContributedTrails } from "../trails";
import { CreateTrailRequest } from "@/data/types";

const mockGetUserToken = jest.mocked(getUserToken);

const baseRequest = {
  name: "Testled",
  trailLength: 5,
  classification: 1,
  accessibility: false,
  accessibilityInfo: "",
  trailSymbol: "circle",
  trailSymbolImage: "file:///symbol.jpg",
  description: "kort",
  fullDescription: "lång",
  coordinates: "59.3,18.0",
  tags: [],
  isVerified: false,
  city: "Borås",
  images: [],
} as unknown as CreateTrailRequest;

beforeEach(() => {
  mockGetUserToken.mockResolvedValue("bearer-token");
});

describe("addTrail", () => {
  it("makes POST to /trails/create", async () => {
    mockFetch(200);
    await addTrail(baseRequest);
    expect(fetch).toHaveBeenCalledWith("http://test/api/v1/trails/create", expect.objectContaining({ method: "POST" }));
  });

  it("returns success: true when the response is ok", async () => {
    mockFetch(200);
    const result = await addTrail(baseRequest);
    expect(result).toEqual({ success: true });
  });

  it("throws when the response is not ok", async () => {
    mockFetch(400);
    await expect(addTrail(baseRequest)).rejects.toMatchObject({ status: 400 });
  });

  it("throws when there is no auth token", async () => {
    mockGetUserToken.mockResolvedValue(null);
    await expect(addTrail(baseRequest)).rejects.toThrow("User not authenticated");
  });
});

describe("getPopularContributedTrails", () => {
  it("sends the position as query parameters", async () => {
    mockFetch(200, []);
    await getPopularContributedTrails(57.71, 11.97);
    expect(fetch).toHaveBeenCalledWith(
      "http://test/api/v1/trails/popular-contributions?latitude=57.71&longitude=11.97",
      expect.anything(),
    );
  });

  it("asks without parameters when the position is unknown", async () => {
    mockFetch(200, []);
    await getPopularContributedTrails();
    expect(fetch).toHaveBeenCalledWith("http://test/api/v1/trails/popular-contributions", expect.anything());
  });
});
