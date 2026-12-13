// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { Review } from "@/data/types";

export function review(overrides: Partial<Review> = {}): Review {
  return {
    identifier: "r1",
    rating: 4,
    trailReview: "Fin stig, lite blöt i mitten.",
    userName: "Alva",
    createdAt: "2026-05-01T10:00:00Z",
    userIdentifier: "someone-else",
    trailIdentifier: "trail-1",
    ...overrides,
  };
}
