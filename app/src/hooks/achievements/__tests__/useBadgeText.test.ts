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
import { SERVER_CATALOG, achievement, hiddenSecret, locked, unlocked } from "@/test/fixtures/achievement";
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
        if (/^(time|holiday)/.test(key)) texts.push((await textOf(hiddenSecret(key, iconKey))).condition);

        for (const text of texts) expect(text).not.toMatch(/^$|badges\.|\{\{/);
      }
    }
  },
);

// keep-comment: a quarter of a 320 dp screen fits about ten letters; a longer word needs a soft hyphen (\u00ad) in the locale file
it.each(["sv", "en"])("has no badge name with a word too long for the grid, in %s", async (language) => {
  await i18n.changeLanguage(language);

  for (const [iconKey, keys] of Object.entries(SERVER_CATALOG)) {
    for (const key of keys) {
      const { name } = await textOf(unlocked(key, iconKey));
      for (const part of name.split(/[\s\u00ad]/)) expect(part).toMatch(/^.{1,10}$/);
    }
  }
});
