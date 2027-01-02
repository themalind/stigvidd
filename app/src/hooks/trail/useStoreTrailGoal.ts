// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { WalkedRoute } from "@/data/types";
import { useTrailProgress } from "@/hooks/achievements/useTrailProgress";
import { logger } from "@/services/logger";
import { saveTrailGoal } from "@/services/trail-goal";
import { useEffect } from "react";
import { useTrailPath } from "./useTrailPath";

// keep-comment: hands the recording what it needs to stop at the end of the trail being walked; undefined when none is
export function useStoreTrailGoal(route: WalkedRoute | undefined): void {
  const trailIdentifier = route?.identifier;
  const path = useTrailPath(route);
  const { progressQuery } = useTrailProgress(route);
  const coveredParts = progressQuery.data?.coveredParts;

  useEffect(() => {
    if (!trailIdentifier || !path || !coveredParts) return;
    saveTrailGoal({ trailIdentifier, path, coveredParts }).catch((error: unknown) =>
      logger.warn("Storing the walked trail's goal failed", { errorMessage: String(error) }),
    );
  }, [trailIdentifier, path, coveredParts]);
}
