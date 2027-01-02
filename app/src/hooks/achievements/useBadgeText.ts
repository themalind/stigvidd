// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { Badge, isHidden, isUnlocked } from "@/utils/achievements/badges";
import { formatFloored } from "@/utils/format/format-distance";
import { useTranslation } from "react-i18next";

const PROGRESS_TEXTS = {
  km: "badges.progressKm",
  count: "badges.progress",
  trails: "badges.progressTrails",
  boxes: "badges.progressBoxes",
} as const;

export interface BadgeText {
  name: string;
  // keep-comment: what the badge takes, or only the hint for a hidden one
  condition: string;
  // keep-comment: null once unlocked, for a hidden badge, and for a box, which is either empty or filled
  progress: string | null;
  // keep-comment: the whole badge as one sentence, for a screen reader
  label: string;
}

export function useBadgeText(badge: Badge): BadgeText {
  const { t } = useTranslation();
  const { family, level, progress } = badge;

  if (isHidden(badge)) {
    const name = t("badges.hidden");
    const hint = family.kind === "secret" || family.kind === "box" ? t(`badges.${family.text}.hint`) : "";
    return { name, condition: hint, progress: null, label: name };
  }

  const box = family.kind === "box" && {
    length: t(`badges.box.length.${family.length}`),
    span: t(`badges.box.span.${family.length}`),
    difficulty: t(`trail.classification.${family.difficulty}`),
    trail: t(`badges.box.trail.${family.difficulty}`),
  };
  const details = { count: level, area: badge.area?.name ?? "", ...box };
  const name = t(`badges.${family.text}.name`, details);
  const condition = t(`badges.${family.text}.condition`, details);
  // keep-comment: without the soft hyphens that say where a long name may break, which are not for reading aloud
  const spoken = name.replaceAll("\u00ad", "");
  if (isUnlocked(badge)) {
    return { name, condition, progress: null, label: t("badges.unlockedLabel", { name: spoken }) };
  }
  if (!progress || box) return { name, condition, progress: null, label: spoken };

  const amounts = { current: formatFloored(progress.current), target: progress.target };
  const progressText = t(PROGRESS_TEXTS[family.unit], amounts);
  return { name, condition, progress: progressText, label: `${spoken}, ${progressText}` };
}
