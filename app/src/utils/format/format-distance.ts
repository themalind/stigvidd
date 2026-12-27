// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { floorTo } from "./round-to";

// keep-comment: a recording's distance, to 10 m so it is seen to move while walking
export function formatWalkedKm(metres: number): string {
  return `${(metres / 1000).toFixed(2)} km`;
}

export function decimalComma(value: number | string): string {
  return value.toString().replace(".", ",");
}

// keep-comment: rounded down, so a total never reads as if its target is reached; two decimals below 1, so a short walk shows
export function formatFloored(value: number): string {
  return decimalComma(floorTo(value, value < 1 ? 2 : 1));
}

export function formatDistanceKm(km: number): string {
  const meters = Math.round((km * 1000) / 10) * 10;

  if (meters < 1000) return `${meters} m`;

  const value = km >= 10 ? Math.round(km).toString() : decimalComma(km.toFixed(1));
  return `${value} km`;
}
