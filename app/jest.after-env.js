// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

const AsyncStorage = require("@react-native-async-storage/async-storage");
const { onlineManager } = require("@tanstack/react-query");
const { configure } = require("@testing-library/react-native");
const { takeQueryClients } = require("./src/test/tree");
const { resetNavigationGuard } = require("./src/utils/navigation");

// The default second is tight when every worker is busy; a wait that succeeds is no slower for it.
configure({ asyncUtilTimeout: 4000 });

// A query hook may set a gcTime that outlives the test — useTrails asks for 24 hours — and each
// unclaimed client leaves a timer of that length behind, keeping the Jest worker alive. Clearing
// happens here, before the next test renders, so the tree is already unmounted and nothing
// re-renders outside act().
function disposeQueryClients() {
  for (const client of takeQueryClients()) {
    try {
      client.clear();
    } catch {
      // A client the test already disposed of is nothing to report.
    }
  }
}

// What a test may have left behind in module state or storage. Mocks, spies and jest.replaceProperty are reset by
// clearMocks and restoreMocks in package.json.
async function resetSharedState() {
  jest.useRealTimers();
  onlineManager.setOnline(true);
  // Its 500 ms window would otherwise swallow the first press of the next test.
  resetNavigationGuard();
  await AsyncStorage.clear();
}

beforeEach(disposeQueryClients);
beforeEach(resetSharedState);
afterAll(disposeQueryClients);
