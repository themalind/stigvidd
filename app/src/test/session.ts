// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import * as auth from "@/components/auth/auth-provider";
import { useSyncExternalStore } from "react";

let signedIn = false;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function useFakeAuth() {
  const isAuthenticated = useSyncExternalStore(subscribe, () => signedIn);
  return { isAuthenticated } as ReturnType<typeof auth.useAuth>;
}

// Call inside act once something is rendered, since every useAuth re-renders.
export function setSignedIn(value: boolean) {
  signedIn = value;
  listeners.forEach((listener) => listener());
}

// Replaces useAuth with a session that setSignedIn starts and ends.
export function mockSession(initial: boolean) {
  listeners.clear();
  signedIn = initial;
  jest.spyOn(auth, "useAuth").mockImplementation(useFakeAuth);
}
