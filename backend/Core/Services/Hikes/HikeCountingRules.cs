// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;

namespace Core.Services.Hikes;

// keep-comment: how much of a new hike counts beside the user's earlier ones; the hike itself is always saved
// keep-comment: why these rules: docs/notes/a-duplicate-hike-is-found-by-overlapping-time-not-by-a-similar-route.md
public static class HikeCountingRules
{
    public static decimal CountedKm(HikeMetrics metrics, HikeCountingContext earlier, HikeMetricsLimits limits)
    {
        if (earlier.SamePathSaved || earlier.SameDay.Any(other => IsSameWalk(metrics, other, limits)))
        {
            return 0m;
        }

        var leftToday = Math.Max(0m, limits.DailyCapKm - earlier.SameDay.Sum(other => other.CountedKm));
        return Math.Min(metrics.CountedKm, leftToday);
    }

    // keep-comment: one person cannot walk two hikes at once, so a large overlap in time is one walk sent twice
    private static bool IsSameWalk(HikeMetrics metrics, CountedHike other, HikeMetricsLimits limits)
    {
        if (metrics.StartedAt is not DateTime start || metrics.EndedAt is not DateTime end
            || other.StartedAt is not DateTime otherStart || other.EndedAt is not DateTime otherEnd)
        {
            return false;
        }

        var overlap = (Min(end, otherEnd) - Max(start, otherStart)).TotalSeconds;
        var shorter = Math.Min((end - start).TotalSeconds, (otherEnd - otherStart).TotalSeconds);

        return shorter <= 0 ? overlap >= 0 : overlap >= shorter * limits.DuplicateOverlapShare;
    }

    private static DateTime Min(DateTime a, DateTime b)
    {
        return a < b ? a : b;
    }

    private static DateTime Max(DateTime a, DateTime b)
    {
        return a > b ? a : b;
    }
}
