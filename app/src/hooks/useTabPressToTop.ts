// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { useScrollToTop } from "expo-router";
import { useMemo } from "react";

// keep-comment: acts on a tab's first screen only; jest.setup.js stubs it, since it throws outside a navigator
export function useTabPressToTop(scrollToTop: () => void) {
  const target = useMemo(() => ({ current: { scrollToTop } }), [scrollToTop]);
  useScrollToTop(target);
}
