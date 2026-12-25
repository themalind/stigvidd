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

import { mockFetch } from "@/test/fetch";
import { getPopularContributedTrails } from "../trails";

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
