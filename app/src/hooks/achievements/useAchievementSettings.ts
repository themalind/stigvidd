// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import {
  chooseAchievementTitle,
  deleteAllAchievements,
  getAchievementSettings,
  setAchievementsEnabled,
} from "@/api/achievements";
import { showErrorAtom } from "@/atoms/snackbar-atoms";
import { queryKeys } from "@/constants/query-keys";
import { AchievementSettings } from "@/data/types";
import { track } from "@/services/analytics";
import { type Query, queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { refetchUnseenBadges } from "./unseen-badges";

export const achievementSettingsQueryOptions = queryOptions({
  queryKey: queryKeys.achievements.settings,
  queryFn: getAchievementSettings,
});

export function useAchievementSettings() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const setErrorMsg = useSetAtom(showErrorAtom);

  const settingsQuery = useQuery(achievementSettingsQueryOptions);

  const store = (settings: AchievementSettings) => {
    queryClient.setQueryData(queryKeys.achievements.settings, settings);
    const dependents = {
      queryKey: queryKeys.achievements.all,
      predicate: (query: Query) => query.queryKey[1] !== queryKeys.achievements.settings[1],
    };
    // keep-comment: removed when off, since a disabled query still returns what is cached
    if (settings.enabled) void queryClient.invalidateQueries(dependents);
    else queryClient.removeQueries(dependents);
  };

  const setEnabled = useMutation({
    mutationFn: (enabled: boolean) => setAchievementsEnabled(enabled),
    onSuccess: (settings) => {
      store(settings);
      if (settings.enabled) {
        track("achievements.turned_on", {});
        // keep-comment: the server gives the badges of earlier walks a moment after it is turned on
        void refetchUnseenBadges(queryClient);
      } else {
        track("achievements.turned_off", { deleted: false });
      }
    },
    onError: () => {
      setErrorMsg(t("achievements.saveError"));
    },
  });

  const chooseTitle = useMutation({
    mutationFn: (titleKey: string | null) => chooseAchievementTitle(titleKey),
    // keep-comment: one at a time, so the last choice is the one the server keeps
    scope: { id: "achievement-title" },
    onSuccess: (settings) => {
      queryClient.setQueryData(queryKeys.achievements.settings, settings);
      track("achievements.title_chosen", {});
    },
    onError: () => {
      setErrorMsg(t("achievements.saveError"));
      // keep-comment: the title can have been deleted on another phone
      void queryClient.invalidateQueries({ queryKey: queryKeys.achievements.all });
    },
  });

  const deleteAll = useMutation({
    mutationFn: () => deleteAllAchievements(),
    onSuccess: () => {
      store({ enabled: false });
      track("achievements.turned_off", { deleted: true });
    },
    onError: () => {
      setErrorMsg(t("achievements.deleteError"));
    },
  });

  return { settingsQuery, setEnabled, chooseTitle, deleteAll };
}
