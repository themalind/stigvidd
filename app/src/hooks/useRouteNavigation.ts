// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { type RouteNavigation } from "@/services/open-route-beneath";
import { useNavigationContainerRef, usePathname } from "expo-router";
import { useEffect, useMemo, useRef } from "react";

// keep-comment: the same object on every render; it reads the path and state of the moment it is asked, also after an await
export function useRouteNavigation(): RouteNavigation {
  const pathname = usePathname();
  const currentPath = useRef(pathname);
  const navigation = useNavigationContainerRef();

  useEffect(() => {
    currentPath.current = pathname;
  }, [pathname]);

  return useMemo(
    () => ({ currentPath: () => currentPath.current, rootState: () => navigation.getRootState() }),
    [navigation],
  );
}
