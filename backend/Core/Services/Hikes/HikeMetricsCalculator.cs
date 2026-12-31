// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.TrailImport.Matching;
using Infrastructure.Data.Entities;
using NetTopologySuite.Geometries;

namespace Core.Services.Hikes;

public static class HikeMetricsCalculator
{
    // keep-comment: reportedKm is the app's HikeLength; it only caps a hike without times, whose pauses and speed the path cannot show
    public static HikeMetrics Calculate(LineString path, HikeTrackTimes? times, decimal reportedKm, DateTime savedAtUtc, HikeMetricsLimits limits)
    {
        // keep-comment: an empty path walks nowhere, so it counts 0 km, and its empty fingerprint matches no real path
        var fingerprint = path.IsEmpty ? string.Empty : GeometryFingerprint.Compute(path);

        if (times is null)
        {
            return new HikeMetrics
            {
                LocalDate = DateOnly.FromDateTime(savedAtUtc),
                PathFingerprint = fingerprint,
                CountedKm = Math.Min(ToKm(PathMetrics.LengthMetres(path)), reportedKm),
            };
        }

        var offsets = times.PointOffsetsSeconds;
        var endedAt = times.StartedAt.AddSeconds(offsets.Count == 0 ? 0 : offsets[^1]);
        // keep-comment: only the day is corrected; StartedAt and EndedAt stay as recorded, to find a duplicate
        var dayStart = HikeStart.ByServerClock(times.StartedAt, endedAt, savedAtUtc);

        return new HikeMetrics
        {
            StartedAt = times.StartedAt,
            EndedAt = endedAt,
            UtcOffsetMinutes = times.UtcOffsetMinutes,
            LocalDate = DateOnly.FromDateTime(dayStart.AddMinutes(times.UtcOffsetMinutes ?? 0)),
            PathFingerprint = fingerprint,
            CountedKm = ToKm(WalkedDistance.Metres(PathMetrics.StepMetres(path), times, limits)),
        };
    }

    private static decimal ToKm(double metres)
    {
        return Math.Round((decimal)metres / 1000m, 3);
    }
}
