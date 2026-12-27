// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import AchievementsInfo from "@/components/achievements/achievements-info";
import RecordingControls from "@/components/hike/recorder/recording-controls";
import RouteFollowView, { FollowObstacles } from "@/components/map/route-follow-view";
import { SCREEN_PADDING } from "@/constants/constants";
import { LatLng, WalkedTrail } from "@/data/types";
import { useStartTrailWalk } from "@/hooks/trail/useStartTrailWalk";
import { useTrailWalkCoverage } from "@/hooks/trail/useTrailWalkCoverage";
import { useTickingNow } from "@/hooks/useTickingNow";
import { MIN_SEGMENT_DISTANCE } from "@/services/location-task";
import { useLocationTracking } from "@/services/use-location-tracking";
import FormattedTime from "@/utils/format/format-time-from-ms";
import { hasRecordedPoints, recordedWalk } from "@/utils/geo/recorded-walk";
import { useEffect, useEffectEvent, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";
import { Text } from "react-native-paper";
import OffTrailBanner from "./off-trail-banner";
import TrailWalkFinish from "./trail-walk-finish";
import TrailWalkHeader from "./trail-walk-header";

interface Props {
  trail: WalkedTrail;
  path: GeoJSON.Position[];
  isLoading: boolean;
  errorMessage?: string;
  obstacles?: FollowObstacles;
}

function position(point: LatLng): GeoJSON.Position {
  return [point.longitude, point.latitude];
}

// keep-comment: the follow view of a trail being walked, or ready to be: the walked parts over the faded trail, the walk's state and its controls
export default function TrailWalkFollow({ trail, path, isLoading, errorMessage, obstacles }: Props) {
  const { t } = useTranslation();
  const {
    startTracking,
    stopTracking,
    stopAtTrailEnd,
    resetTracking,
    isTracking,
    hike,
    currentSegment,
    getActiveTime,
  } = useLocationTracking();

  const { start, isLocating } = useStartTrailWalk(path, () => startTracking(trail));

  const now = useTickingNow(isTracking);

  // keep-comment: the foreground fixes are a different stream from the stored ones, so the measure waits for the stored (about 2 s)
  const walk = useMemo(() => recordedWalk(hike, currentSegment), [hike, currentSegment]);
  const coverage = useTrailWalkCoverage(trail.identifier, walk);

  const covered = useMemo(() => (coverage?.covered ?? []).map((line) => line.map(position)), [coverage]);
  const offTrail = isTracking ? coverage?.offTrail : null;
  const offRouteLine = useMemo(
    () => (offTrail ? [position(offTrail.position), position(offTrail.nearest)] : undefined),
    [offTrail],
  );

  const hasData = hasRecordedPoints(hike, currentSegment);
  const started = isTracking || hasData;
  // keep-comment: before the stored recording is read, another one can look like this walk; its controls are never shown here
  const foreign = (hike.segments.length > 0 || currentSegment !== null) && hike.trail?.identifier !== trail.identifier;

  // keep-comment: once per walk, so whoever keeps walking after the end is not stopped again
  const atTheEnd =
    isTracking &&
    !foreign &&
    !hike.trailEnd &&
    hike.totalDistance >= MIN_SEGMENT_DISTANCE &&
    coverage?.finished === true;
  const stopAtTheEnd = useEffectEvent(() => void stopAtTrailEnd());
  useEffect(() => {
    if (atTheEnd) stopAtTheEnd();
  }, [atTheEnd]);

  return (
    <RouteFollowView
      idPrefix="walk"
      path={path}
      title={trail.name}
      isLoading={isLoading}
      errorMessage={errorMessage}
      obstacles={obstacles}
      covered={covered}
      offRouteLine={offRouteLine}
      header={
        started && !foreign ? (
          <View style={s.header}>
            <TrailWalkHeader
              recording={isTracking}
              percent={coverage?.percent ?? null}
              walkedMetres={hike.totalDistance}
              leftMetres={coverage ? Math.max(0, coverage.trailMetres - coverage.metres) : null}
              time={FormattedTime(getActiveTime(now))}
            />
            {offTrail && <OffTrailBanner metres={offTrail.metres} />}
          </View>
        ) : undefined
      }
      footer={
        !foreign && (
          <View style={s.footer}>
            {!started && (
              <View style={s.hintRow}>
                <Text style={s.hint}>{t("walkTrail.counts")}</Text>
                <AchievementsInfo />
              </View>
            )}
            <View style={started && s.controls}>
              <RecordingControls
                slim
                hike={hike}
                isTracking={isTracking}
                hasData={hasData}
                startLabel={isLocating ? t("map.locating") : t("walkTrail.start")}
                startBusy={isLoading || isLocating}
                discard={{
                  label: t("walkTrail.discard"),
                  title: t("walkTrail.discardTitle"),
                  question: t("walkTrail.discardQuestion"),
                  keepLabel: t("walkTrail.discardKeep"),
                }}
                saveLabel={hike.trailEnd ? t("walkTrail.saveWalk") : t("walkTrail.saveSoFar")}
                resumeLabel={t("walkTrail.keepWalking")}
                onStart={() => void start()}
                onPause={() => void stopTracking()}
                onResume={() => void startTracking()}
                onReset={resetTracking}
              />
            </View>
            {hike.trailEnd === "reached" && !isTracking && (
              <TrailWalkFinish
                trailName={trail.name}
                hike={hike}
                onKeepWalking={() => void startTracking()}
                onSaved={() => void resetTracking()}
              />
            )}
          </View>
        )
      }
    />
  );
}

const s = StyleSheet.create({
  header: {
    gap: 8,
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: SCREEN_PADDING,
    paddingVertical: 8,
  },
  controls: {
    flex: 1,
  },
  hintRow: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  hint: {
    flexShrink: 1,
    fontSize: 12,
    lineHeight: 16,
  },
});
