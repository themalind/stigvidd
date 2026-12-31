// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { useState } from "react";
import { useTranslation } from "react-i18next";

const CHEERS = [
  "celebration.cheers.yay",
  "celebration.cheers.woho",
  "celebration.cheers.hurra",
  "celebration.cheers.tjoho",
  "celebration.cheers.whoop",
  "celebration.cheers.wow",
] as const;

// keep-comment: a random cheer, the same for as long as the component is mounted
export function useCheer(): string {
  const { t } = useTranslation();
  const [cheer] = useState(() => CHEERS[Math.floor(Math.random() * CHEERS.length)] ?? CHEERS[0]);
  return t(cheer);
}
