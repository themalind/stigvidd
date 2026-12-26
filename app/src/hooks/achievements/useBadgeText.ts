// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { Badge, isHidden, isUnlocked } from "@/utils/achievements/badges";
import { useTranslation } from "react-i18next";

export interface BadgeText {
  name: string;
  // keep-comment: what the badge takes, or only the hint for a hidden one
  condition: string;
  // keep-comment: null once unlocked and for a hidden badge
  progress: string | null;
  // keep-comment: the whole badge as one sentence, for a screen reader
  label: string;
}

// keep-comment: rounded down to one decimal, so a locked badge never reads as if its target is reached
function formatCurrent(current: number): string {
  return (Math.floor(current * 10) / 10).toString().replace(".", ",");
}

export function useBadgeText(badge: Badge): BadgeText {
  const { t } = useTranslation();
  const { family, level, progress } = badge;

  if (isHidden(badge)) {
    const name = t("badges.hidden");
    const hint = family.kind === "secret" ? t(`badges.${family.text}.hint`) : "";
    return { name, condition: hint, progress: null, label: name };
  }

  const name = t(`badges.${family.text}.name`, { count: level });
  const condition = t(`badges.${family.text}.condition`, { count: level });
  // keep-comment: without the soft hyphens that say where a long name may break, which are not for reading aloud
  const spoken = name.replaceAll("\u00ad", "");
  if (isUnlocked(badge)) {
    return { name, condition, progress: null, label: t("badges.unlockedLabel", { name: spoken }) };
  }
  if (!progress) return { name, condition, progress: null, label: spoken };

  const amounts = { current: formatCurrent(progress.current), target: progress.target };
  const progressText = family.unit === "km" ? t("badges.progressKm", amounts) : t("badges.progress", amounts);
  return { name, condition, progress: progressText, label: `${spoken}, ${progressText}` };
}
