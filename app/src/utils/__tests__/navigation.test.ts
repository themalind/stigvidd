// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { guardedNavigate, resetNavigationGuard, screensInTab } from "@/utils/navigation";

const navigate = jest.fn();

beforeEach(() => {
  jest.useFakeTimers();
});

it("lets only the first of two quick presses navigate", () => {
  guardedNavigate(navigate);
  jest.advanceTimersByTime(499);
  guardedNavigate(navigate);

  expect(navigate).toHaveBeenCalledTimes(1);
});

it("navigates again once the window has passed", () => {
  guardedNavigate(navigate);
  jest.advanceTimersByTime(500);
  guardedNavigate(navigate);

  expect(navigate).toHaveBeenCalledTimes(2);
});

it("navigates at once after a reset", () => {
  guardedNavigate(navigate);
  resetNavigationGuard();
  guardedNavigate(navigate);

  expect(navigate).toHaveBeenCalledTimes(2);
});

it("lists the screens open in the named tab, and nothing for a tab that has not been opened", () => {
  const state = {
    routes: [
      {
        name: "(tabs)",
        state: {
          routes: [
            { name: "(home)", state: { routes: [{ name: "index" }] } },
            { name: "trails", state: { routes: [{ name: "index" }, { name: "trail/[identifier]" }] } },
            { name: "events" },
          ],
        },
      },
    ],
  };

  expect(screensInTab(state, "trails")).toEqual(["index", "trail/[identifier]"]);
  expect(screensInTab(state, "events")).toBeUndefined();
});
