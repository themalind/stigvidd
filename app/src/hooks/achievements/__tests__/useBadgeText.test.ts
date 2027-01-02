// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { useBadgeText } from "@/hooks/achievements/useBadgeText";
import i18n from "@/i18n";
import { Achievement } from "@/data/types";
import { defined } from "@/test/defined";
import {
  SERVER_CATALOG,
  achievement,
  areaBadge,
  boxBadge,
  hiddenSecret,
  locked,
  unlocked,
} from "@/test/fixtures/achievement";
import { renderHookWithProviders } from "@/test/render";
import { knownBadges } from "@/utils/achievements/badges";

async function textOf(achievement: Achievement) {
  const badge = defined(knownBadges([achievement])[0], achievement.key);
  const { result } = await renderHookWithProviders(() => useBadgeText(badge));
  return result.current;
}

afterEach(() => i18n.changeLanguage("sv"));

it("tells how far a locked badge is, in the unit it is counted in", async () => {
  expect(await textOf(locked("hikes.count.10", "hikes-count", 7, 10))).toEqual({
    name: "10 turer",
    condition: "Gå 10 turer på minst 0,5 km.",
    progress: "7 av 10",
    label: "10 turer, 7 av 10",
  });
  expect(await textOf(locked("distance.journey", "distance-journey", 127.4, 2863))).toMatchObject({
    progress: "127,4 av 2863\u00a0km",
    label: "Den långa resan, 127,4 av 2863\u00a0km",
  });
});

it("names an area's badge after the area, and counts its trails", async () => {
  expect(await textOf(areaBadge(17, "Rya åsar", { Norra: true, Södra: false }))).toEqual({
    name: "Hemma på Rya åsar",
    condition: "Gå klart alla leder i området Rya åsar.",
    progress: "1 av 2 leder",
    label: "Hemma på Rya åsar, 1 av 2 leder",
  });
});

it("names a box after its length and difficulty, and gives an empty one no progress", async () => {
  expect(await textOf(boxBadge("medium.long", { Norra: 11.5 }))).toEqual({
    name: "Lång · Medel",
    condition: "Gå klart en medelsvår led på 10–15 km på en enda tur.",
    progress: null,
    label: "Lång · Medel",
  });
});

it("never calls a locked badge done, not even when it comes without progress", async () => {
  expect(await textOf(achievement({ key: "weeks.4", iconKey: "weeks" }))).toMatchObject({
    progress: null,
    label: "Veckovandraren 4",
  });
});

it("never rounds a locked badge up to its target", async () => {
  expect((await textOf(locked("distance.total.10", "distance-total", 9.99, 10))).progress).toBe("9,9 av 10\u00a0km");
});

it("says that an unlocked badge is done, without progress", async () => {
  expect(await textOf(unlocked("hikes.count.1", "hikes-count"))).toMatchObject({
    name: "1 tur",
    progress: null,
    label: "1 tur, klart",
  });
});

it("gives only a hint for a hidden secret badge", async () => {
  expect(await textOf(hiddenSecret("time.evening.10", "time-evening"))).toEqual({
    name: "Hemligt märke",
    condition: "När solen går ner…",
    progress: null,
    label: "Hemligt märke",
  });
});

it.each(["sv", "en"])(
  "has a text for every badge in the catalog, and a hint for every secret one, in %s",
  async (language) => {
    await i18n.changeLanguage(language);

    for (const [iconKey, keys] of Object.entries(SERVER_CATALOG)) {
      for (const key of keys) {
        const { name, condition } = await textOf(unlocked(key, iconKey));
        const texts = [name, condition];
        if (defined(knownBadges([unlocked(key, iconKey)])[0], key).family.kind === "secret" || key.endsWith(".extreme"))
          texts.push((await textOf(hiddenSecret(key, iconKey))).condition);

        for (const text of texts) expect(text).not.toMatch(/^$|badges\.|\{\{/);
      }
    }
  },
);

// keep-comment: a quarter of a 320 dp screen fits about ten letters; a longer word needs a soft hyphen (\u00ad) in the locale file
it.each(["sv", "en"])("has no word of its own too long for the grid in a badge name, in %s", async (language) => {
  await i18n.changeLanguage(language);

  for (const [iconKey, keys] of Object.entries(SERVER_CATALOG)) {
    for (const key of keys) {
      const { name } = await textOf(unlocked(key, iconKey));
      // keep-comment: an area's name comes from the server and is left out here, which leaves a space at the end
      for (const part of name.trim().split(/[\s\u00ad]/)) expect(part).toMatch(/^.{1,10}$/);
    }
  }
});
