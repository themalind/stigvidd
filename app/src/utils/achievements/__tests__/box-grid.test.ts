// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { Achievement } from "@/data/types";
import { boxBadge, hiddenSecret } from "@/test/fixtures/achievement";
import { knownBadges } from "../badges";
import { boxGrid } from "../box-grid";

const DONE = "2026-12-01T10:00:00Z";
const hiddenExtreme = (difficulty: string) => hiddenSecret(`oneshot.${difficulty}.extreme`, "oneshot");

function grid(...achievements: Achievement[]) {
  const { rows, hidden, ...counts } = boxGrid(knownBadges(achievements));
  return {
    rows: rows.map(({ length, boxes }) => [length, ...boxes.map((box) => box?.key ?? null)]),
    hidden: hidden?.key ?? null,
    counts,
  };
}

it("puts the boxes in rows by length and columns by difficulty, without the lengths no trail has", () => {
  const { rows } = grid(
    boxBadge("hard.long", { A: 12 }),
    boxBadge("medium.short", { B: 3 }),
    boxBadge("easy.long", {}),
  );

  expect(rows).toEqual([
    ["short", null, "oneshot.medium.short", null],
    ["long", "oneshot.easy.long", null, "oneshot.hard.long"],
  ]);
});

it("hides the secret row behind one box until one of its boxes is filled", () => {
  const locked = grid(boxBadge("easy.short", { A: 3 }), hiddenExtreme("medium"), hiddenExtreme("hard"));
  expect(locked.rows.map(([length]) => length)).toEqual(["short"]);
  expect(locked.hidden).toBe("oneshot.medium.extreme");

  const found = grid(hiddenExtreme("medium"), { ...boxBadge("hard.extreme", { B: 42 }, DONE), secret: true });
  expect(found.rows).toEqual([["extreme", null, "oneshot.medium.extreme", "oneshot.hard.extreme"]]);
  expect(found.hidden).toBeNull();
});

it("counts the boxes that are no secret", () => {
  const { counts } = grid(
    boxBadge("easy.short", { A: 3 }, DONE),
    boxBadge("easy.mid", { B: 7 }),
    { ...boxBadge("easy.extreme", { C: 42 }, DONE), secret: true },
    hiddenExtreme("hard"),
  );

  expect(counts).toEqual({ filled: 1, total: 2 });
});
