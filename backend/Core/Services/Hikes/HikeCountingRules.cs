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
        if (earlier.SamePathSaved || earlier.Others.Any(other => IsSameWalk(metrics, other, limits)))
        {
            return 0m;
        }

        var sameDayKm = earlier.Others.Where(other => other.LocalDate == metrics.LocalDate).Sum(other => other.CountedKm);
        var leftToday = Math.Max(0m, limits.DailyCapKm - sameDayKm);
        return Math.Min(metrics.CountedKm, leftToday);
    }

    // keep-comment: one person cannot walk two hikes at once, so a large overlap in time is one walk sent twice; on different days
    // keep-comment: the longer hike decides, so a recording left running does not swallow the walks of the days after
    private static bool IsSameWalk(HikeMetrics metrics, CountedHike other, HikeMetricsLimits limits)
    {
        if (metrics.StartedAt is not DateTime start || metrics.EndedAt is not DateTime end
            || other.StartedAt is not DateTime otherStart || other.EndedAt is not DateTime otherEnd)
        {
            return false;
        }

        var overlap = (Min(end, otherEnd) - Max(start, otherStart)).TotalSeconds;
        var length = (end - start).TotalSeconds;
        var otherLength = (otherEnd - otherStart).TotalSeconds;
        var compared = metrics.LocalDate == other.LocalDate ? Math.Min(length, otherLength) : Math.Max(length, otherLength);

        return compared <= 0 ? overlap >= 0 : overlap >= compared * limits.DuplicateOverlapShare;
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
