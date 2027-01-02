// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { BOX_DIFFICULTIES, BOX_LENGTHS, BoxFamily, BoxLength } from "@/constants/badge-families";
import { Badge, isHidden, isUnlocked } from "./badges";

export type BoxBadge = Badge & { family: BoxFamily };

export interface BoxRow {
  length: BoxLength;
  // keep-comment: one for each difficulty; null where no trail fits
  boxes: (BoxBadge | null)[];
}

export interface BoxGrid {
  rows: BoxRow[];
  // keep-comment: stands for the secret row until one of its boxes is filled; null after that, and when no trail fits it
  hidden: BoxBadge | null;
  // keep-comment: of the boxes that are no secret
  filled: number;
  total: number;
}

export function isBox(badge: Badge): badge is BoxBadge {
  return badge.family.kind === "box";
}

export function boxGrid(badges: Badge[]): BoxGrid {
  const boxes = badges.filter(isBox);
  const open = boxes.filter((box) => !box.secret);
  const rows = BOX_LENGTHS.map((length) => ({
    length,
    boxes: BOX_DIFFICULTIES.map(
      (difficulty) => boxes.find(({ family }) => family.length === length && family.difficulty === difficulty) ?? null,
    ),
  }));

  return {
    rows: rows.filter((row) => row.boxes.some((box) => box && !isHidden(box))),
    hidden: boxes.some((box) => box.secret && isUnlocked(box)) ? null : (boxes.find(isHidden) ?? null),
    filled: open.filter(isUnlocked).length,
    total: open.length,
  };
}
