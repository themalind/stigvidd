// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { useAuth } from "@/components/auth/auth-provider";
import { useQuery } from "@tanstack/react-query";
import { achievementSettingsQueryOptions } from "./useAchievementSettings";

// keep-comment: false until a signed-in user's settings are read and say on; asks nothing for a signed-out user
export function useAchievementsEnabled(): boolean {
  const { isAuthenticated } = useAuth();
  const settingsQuery = useQuery({ ...achievementSettingsQueryOptions, enabled: isAuthenticated });
  return isAuthenticated && settingsQuery.data?.enabled === true;
}
