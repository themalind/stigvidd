// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import type { NotificationHandler, PushData } from "./notifications";
import { openRouteBeneath, RouteNavigation } from "./open-route-beneath";

export async function openPushRoute(
  handler: NotificationHandler,
  data: PushData,
  navigation: RouteNavigation,
): Promise<void> {
  const route = handler.route(data);
  if (!route) return;
  await openRouteBeneath(route, handler.routeBeneath?.(data), navigation, "Push route");
}
