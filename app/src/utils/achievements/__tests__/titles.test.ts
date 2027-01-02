// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { Achievement } from "@/data/types";
import { titled, unlocked } from "@/test/fixtures/achievement";
import { knownBadges } from "../badges";
import { gainedTitle } from "../titles";

const NIGHT = titled("time.night", "time-night");
const WEEKS = titled("weeks.4", "weeks");
const kmTitle = (km: number) => ({ ...titled(`distance.total.${km}`, "distance-total"), targetKm: km });

interface Case {
  selected?: string;
  earlier?: Achievement[];
  waiting?: Achievement[];
}

function gained(badges: Achievement[], { selected, earlier = [], waiting = [] }: Case = {}) {
  const result = gainedTitle({
    badges: knownBadges(badges),
    unseen: knownBadges([...badges, ...waiting]),
    all: knownBadges([...earlier, ...badges, ...waiting]),
    selectedKey: selected ?? null,
  });
  return result && { key: result.title.key, isFirst: result.isFirst };
}

describe("gainedTitle", () => {
  it("is the first title when the server chose it and the user had none", () => {
    expect(gained([WEEKS, NIGHT], { selected: "time.night" })).toEqual({ key: "time.night", isFirst: true });
  });

  it("is one to ask about when the server has chosen none", () => {
    expect(gained([NIGHT])).toEqual({ key: "time.night", isFirst: false });
  });

  it("is one to ask about when the server chose one that is not celebrated yet", () => {
    expect(gained([NIGHT], { selected: "weeks.4", waiting: [WEEKS] })).toEqual({ key: "time.night", isFirst: false });
  });

  it("is nothing when the user shows another that the badges gave", () => {
    expect(gained([NIGHT, kmTitle(50)], { selected: "time.night", earlier: [WEEKS] })).toBeNull();
  });

  it("is still the first when a later walk, not celebrated yet, gave another", () => {
    expect(gained([NIGHT], { selected: "time.night", waiting: [WEEKS] })).toEqual({ key: "time.night", isFirst: true });
  });

  it("is the longest distance when the badges give several", () => {
    expect(gained([NIGHT, kmTitle(50), kmTitle(250), WEEKS])?.key).toBe("distance.total.250");
  });

  it("is nothing for badges without a title", () => {
    expect(gained([unlocked("hikes.count.1", "hikes-count")])).toBeNull();
  });

  it("is nothing when an earlier badge gave the same title", () => {
    const extreme = (box: string) => titled(`oneshot.${box}.extreme`, "oneshot", "oneshot.extreme");

    expect(gained([extreme("hard")], { earlier: [extreme("easy")] })).toBeNull();
  });
});
