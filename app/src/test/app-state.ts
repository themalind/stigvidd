// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { act } from "@testing-library/react-native";
import { AppState } from "react-native";

// Call it before the render. keep-comment: returns what brings the app back into view
export function trackAppState(): () => Promise<void> {
  const listeners = new Set<(state: "active") => void>();
  jest.spyOn(AppState, "addEventListener").mockImplementation((_type, listener) => {
    listeners.add(listener);
    return { remove: () => listeners.delete(listener) };
  });
  return () => act(async () => listeners.forEach((listener) => listener("active")));
}
