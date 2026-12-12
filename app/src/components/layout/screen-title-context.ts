// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { type ComponentRef, createContext, type RefObject } from "react";
import type { Text } from "react-native";

// keep-comment: lets TabScreen move a screen reader to the title that ScreenHeader draws in its header
export const ScreenTitleContext = createContext<RefObject<ComponentRef<typeof Text> | null> | undefined>(undefined);
