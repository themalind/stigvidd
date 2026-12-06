// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { deleteAllAchievements, getAchievementSettings, setAchievementsEnabled } from "@/api/achievements";
import { showErrorAtom } from "@/atoms/snackbar-atoms";
import { AchievementSettings } from "@/data/types";
import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";

export const achievementSettingsQueryKey = ["achievements", "settings"] as const;

export const achievementSettingsQueryOptions = queryOptions({
  queryKey: achievementSettingsQueryKey,
  queryFn: getAchievementSettings,
});

export function useAchievementSettings() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const setErrorMsg = useSetAtom(showErrorAtom);

  const settingsQuery = useQuery(achievementSettingsQueryOptions);

  const store = (settings: AchievementSettings) => {
    queryClient.setQueryData(achievementSettingsQueryKey, settings);
    // keep-comment: badges and trail progress all depend on the setting
    void queryClient.invalidateQueries({
      queryKey: ["achievements"],
      predicate: (query) => query.queryKey[1] !== achievementSettingsQueryKey[1],
    });
  };

  const setEnabled = useMutation({
    mutationFn: (enabled: boolean) => setAchievementsEnabled(enabled),
    onSuccess: store,
    onError: () => {
      setErrorMsg(t("achievements.saveError"));
    },
  });

  const deleteAll = useMutation({
    mutationFn: () => deleteAllAchievements(),
    onSuccess: () => {
      store({ enabled: false, showSecret: false });
    },
    onError: () => {
      setErrorMsg(t("achievements.deleteError"));
    },
  });

  return { settingsQuery, setEnabled, deleteAll };
}
