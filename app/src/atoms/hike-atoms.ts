// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { atom } from "jotai";

// keep-comment: true while the user trims a walk or is asked about discarding it, so it does not save itself meanwhile
export const isAutoSaveHeldAtom = atom(false);
