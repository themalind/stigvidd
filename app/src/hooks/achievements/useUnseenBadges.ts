// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { markAchievementsSeen } from "@/api/achievements";
import { logger } from "@/services/logger";
import { Badge, knownBadges } from "@/utils/achievements/badges";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { unseenBadgesQueryOptions } from "./unseen-badges";

const MARK_SEEN_RETRIES = 3;

// keep-comment: unlocked badges not celebrated yet, asked for again each time the app comes to the foreground
// keep-comment: one this version does not know stays unseen, so an updated app can celebrate it
export function useUnseenBadges() {
  const { data } = useQuery({ ...unseenBadgesQueryOptions, refetchOnWindowFocus: "always" });
  // keep-comment: a fetch under way when a badge was marked still has it as unseen
  const [seen, setSeen] = useState<ReadonlySet<string>>(new Set());

  const { mutate } = useMutation({
    mutationFn: (keys: string[]) => markAchievementsSeen(keys),
    retry: MARK_SEEN_RETRIES,
    onError: (error) => logger.warn("Marking badges as seen failed", { errorMessage: String(error) }),
  });

  const markSeen = (badges: Badge[]) => {
    const keys = badges.map(({ key }) => key);
    setSeen((before) => new Set([...before, ...keys]));
    mutate(keys);
  };

  const unseen = knownBadges(data?.achievements ?? []).filter(({ key }) => !seen.has(key));
  return { unseen, markSeen };
}
