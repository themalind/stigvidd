// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;

namespace Core.Services.Hikes;

// keep-comment: metrics for hikes saved before HikeMetrics existed, by the same rules as a new hike, oldest first
public static class HikeMetricsBackfill
{
    public static IReadOnlyList<HikeMetrics> Calculate(IReadOnlyList<UncountedHike> uncounted, IReadOnlyList<SavedHikeMetrics> saved, HikeMetricsLimits limits)
    {
        var counted = new List<SavedHikeMetrics>(saved);
        var created = new List<HikeMetrics>();

        foreach (var hike in uncounted.OrderBy(h => h.CreatedAt))
        {
            var path = hike.GeoPath ?? GeoPointFactory.FromLonLatPath([]);
            var metrics = HikeMetricsCalculator.Calculate(path, hike.TrackTimes, hike.HikeLength, hike.CreatedAt, limits);
            metrics.HikeId = hike.HikeId;
            metrics.CountedKm = HikeCountingRules.CountedKm(metrics, ContextFor(metrics, counted), limits);

            counted.Add(new SavedHikeMetrics(metrics.LocalDate, metrics.PathFingerprint, metrics.StartedAt, metrics.EndedAt, metrics.CountedKm));
            created.Add(metrics);
        }

        return created;
    }

    private static HikeCountingContext ContextFor(HikeMetrics metrics, List<SavedHikeMetrics> counted)
    {
        return new HikeCountingContext(
            counted.Exists(c => c.PathFingerprint == metrics.PathFingerprint),
            [.. counted
                .Where(c => c.LocalDate == metrics.LocalDate)
                .Select(c => new CountedHike(c.StartedAt, c.EndedAt, c.CountedKm))]);
    }
}
