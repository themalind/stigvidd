// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Services.Achievements;

public static class HikeLocalTime
{
    public static DateTime? UtcStartOf(AchievementHikeFact hike)
    {
        return hike.StartedAt is { } startedAt ? HikeStart.ByServerClock(startedAt, hike.EndedAt ?? startedAt, hike.SavedAt) : null;
    }

    // keep-comment: the walker's clock time at the start; null without times, without the phone's UTC offset,
    // keep-comment: or when the hike counts no km (a duplicate or a drive), so it gives no badge for its day or hour
    public static DateTime? StartOf(AchievementHikeFact hike)
    {
        if (hike.CountedKm <= 0 || UtcStartOf(hike) is not { } startedAt || hike.UtcOffsetMinutes is not { } offset)
        {
            return null;
        }

        return startedAt.AddMinutes(offset);
    }
}
