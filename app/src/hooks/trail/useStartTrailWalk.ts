// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { showErrorAtom } from "@/atoms/snackbar-atoms";
import { WalkedRoute } from "@/data/types";
import { readCurrentPosition } from "@/services/current-position";
import { showDialog } from "@/services/dialog";
import { logger } from "@/services/logger";
import { cancellation } from "@/utils/cancellation";
import { nearnessToTrail } from "@/utils/geo/haversine";
import { openDirectionsToStart } from "@/utils/map/open-directions";
import { walkedKind } from "@/utils/trail/walked-kind";
import * as Location from "expo-location";
import { useIsFocused } from "expo-router";
import { useSetAtom } from "jotai";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

// keep-comment: begins only near the trail, anywhere along it, since a walk can go on where the last one ended
export function useStartTrailWalk(route: WalkedRoute, path: GeoJSON.Position[], begin: () => Promise<void>) {
  const { t } = useTranslation();
  const showError = useSetAtom(showErrorAtom);
  const [isLocating, setIsLocating] = useState(false);
  const isFocused = useIsFocused();
  const visit = useRef(cancellation());

  // keep-comment: a position that comes after the screen is left, also for another tab, must not start a recording nobody sees
  useEffect(() => {
    const current = cancellation();
    if (!isFocused) current.cancel();
    visit.current = current;
    return current.cancel;
  }, [isFocused]);

  const showTooFar = (trailStart: GeoJSON.Position) =>
    showDialog({
      title: t("walkTrail.tooFarTitle", walkedKind(route)),
      message: t("walkTrail.tooFarText", walkedKind(route)),
      icon: "map-marker-distance",
      actions: [
        { label: t("common.ok") },
        { label: t("map.directionsTitle"), variant: "text", onPress: () => openDirectionsToStart(trailStart, t) },
      ],
    });

  const readPosition = async () => {
    const { granted } = await Location.requestForegroundPermissionsAsync();
    return granted ? (await readCurrentPosition()).coords : null;
  };

  const start = async () => {
    const trailStart = path[0];
    if (!trailStart) {
      showError(t("map.loadError"));
      return;
    }

    const { isCancelled } = visit.current;
    setIsLocating(true);
    try {
      const coords = await readPosition();
      if (isCancelled()) return;
      if (!coords) {
        showError(t("createHike.fgPermissionDenied"));
        return;
      }
      const nearness = nearnessToTrail(coords, path);
      if (nearness === "near") await begin();
      else if (nearness === "uncertain") showError(t("common.impreciseLocation"));
      else showTooFar(trailStart);
    } catch (error) {
      logger.warn("Could not read the current position to start a trail walk", { error: String(error) });
      if (!isCancelled()) showError(t("common.locationError"));
    } finally {
      setIsLocating(false);
    }
  };

  return { start, isLocating };
}
