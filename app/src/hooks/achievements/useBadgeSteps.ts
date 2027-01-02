// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { SEASONS } from "@/data/types";
import { useToday } from "@/hooks/useToday";
import { Badge, isWeekCounted, walkedSeasons } from "@/utils/achievements/badges";
import { formatFloored } from "@/utils/format/format-distance";
import { useTranslation } from "react-i18next";

export interface BadgeStep {
  key: string;
  name: string;
  done: boolean;
  // keep-comment: shown after the name, such as a trail's length
  detail?: string;
  // keep-comment: the name and the detail with whether it is done, for a screen reader
  label: string;
  // keep-comment: the trail or shared hike to open, for one still to walk
  trailIdentifier?: string;
}

// keep-comment: the named parts of a badge; empty for one without any, and while the server does not say which are done
export function useBadgeSteps(badge: Badge): BadgeStep[] {
  const { t } = useTranslation();
  const today = useToday();
  const step = (key: string, name: string, done: boolean): BadgeStep => ({
    key,
    name,
    done,
    label: t(done ? "badges.stepDone" : "badges.stepLeft", { step: name }),
  });

  const seasons = walkedSeasons(badge);
  if (seasons) {
    return SEASONS.map((season) => step(season, t(`badges.season.${season}`), seasons.includes(season)));
  }

  if (badge.area) {
    return badge.area.trails.map(({ identifier, name, completed }) => ({
      ...step(identifier, name, completed),
      trailIdentifier: completed ? undefined : identifier,
    }));
  }

  const trails = badge.boxTrails ?? badge.sharedHikes;
  if (trails) {
    return trails.map(({ identifier, name, lengthKm, completed }) => {
      const detail = `${formatFloored(lengthKm)} km`;
      return {
        ...step(identifier, `${name}, ${detail}`, completed),
        name,
        detail,
        trailIdentifier: completed ? undefined : identifier,
      };
    });
  }

  // keep-comment: two areas can share a name
  if (badge.progress?.areas) return badge.progress.areas.map((area, index) => step(`area-${index}`, area, true));

  const done = isWeekCounted(badge, today);
  if (done === null) return [];
  const name = t(done ? "badges.thisWeek" : "badges.thisWeekLeft");
  return [{ key: "week", name, done, label: done ? t("badges.stepDone", { step: name }) : name }];
}
