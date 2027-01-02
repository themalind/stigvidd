// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { getHikeByIdentifier } from "@/api/hikes";
import { HIKE_GEOMETRY_STALE_TIME } from "@/constants/cache";
import { queryKeys } from "@/constants/query-keys";
import { useQuery } from "@tanstack/react-query";

// keep-comment: own and shared hikes both come through one endpoint, which authorises either
export function useHikeRoute(hikeIdentifier: string, { enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: queryKeys.hikes.route(hikeIdentifier),
    // keep-comment: only coordinates, the part that never changes and that both payloads share
    queryFn: async () => (await getHikeByIdentifier(hikeIdentifier)).coordinates ?? "",
    enabled: enabled && !!hikeIdentifier,
    staleTime: HIKE_GEOMETRY_STALE_TIME,
  });
}
