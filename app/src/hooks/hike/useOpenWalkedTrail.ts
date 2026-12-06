// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { WalkedTrail } from "@/data/types";
import { openRouteBeneath } from "@/services/open-route-beneath";
import { walkedTrailRoutes } from "@/utils/trail/trail-routes";
import { useNavigationContainerRef, usePathname } from "expo-router";
import { useCallback, useEffect, useRef } from "react";

// keep-comment: opens a walked trail's follow screen in the tab it was started in, with the trail page beneath it
export function useOpenWalkedTrail() {
  const pathname = usePathname();
  const currentPath = useRef(pathname);
  const navigation = useNavigationContainerRef();

  useEffect(() => {
    currentPath.current = pathname;
  }, [pathname]);

  return useCallback(
    (trail: WalkedTrail) => {
      const routes = walkedTrailRoutes(trail);
      return openRouteBeneath(
        routes.follow,
        routes.trail,
        { currentPath: () => currentPath.current, rootState: () => navigation.getRootState() },
        "Walked trail route",
      );
    },
    [navigation],
  );
}
