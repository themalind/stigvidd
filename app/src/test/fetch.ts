// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { defined } from "./defined";

// Answers every fetch with this status and body; a string body is sent as it is.
export function mockFetch(status: number, body: unknown = {}, headers?: Record<string, string>) {
  const text = typeof body === "string" ? body : JSON.stringify(body);
  return jest
    .spyOn(global, "fetch")
    .mockImplementation(async () => new Response(status === 204 ? null : text, { status, headers }));
}

// The first request the code under test sent.
export function sentRequest() {
  const [url, init = {}] = defined(jest.mocked(fetch).mock.calls[0], "a request");
  return { url, init, body: init.body, headers: (init.headers ?? {}) as Record<string, string> };
}
