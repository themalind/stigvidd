// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { WalkedTrail } from "@/data/types";
import { useRouteNavigation } from "@/hooks/useRouteNavigation";
import { logger } from "@/services/logger";
import { openRouteBeneath } from "@/services/open-route-beneath";
import { walkedTrailRoutes } from "@/utils/trail/trail-routes";
import { useCallback } from "react";

// keep-comment: opens a walked trail's follow screen in the tab it was started in, with the trail page beneath it; logs its own failure
export function useOpenWalkedTrail() {
  const navigation = useRouteNavigation();

  return useCallback(
    async (trail: WalkedTrail) => {
      const routes = walkedTrailRoutes(trail);
      try {
        await openRouteBeneath(routes.follow, routes.trail, navigation, "Walked trail route");
      } catch (error) {
        logger.error("Opening the walked trail failed", { errorMessage: String(error) });
      }
    },
    [navigation],
  );
}
