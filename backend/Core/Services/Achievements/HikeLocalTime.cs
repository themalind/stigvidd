// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Services.Achievements;

public static class HikeLocalTime
{
    // keep-comment: the walker's clock time at the start; null without times, without the phone's UTC offset,
    // keep-comment: or when the hike counts no km (a duplicate or a drive), so it gives no badge for its day or hour
    public static DateTime? StartOf(AchievementHikeFact hike)
    {
        if (hike.CountedKm <= 0 || hike.StartedAt is not { } startedAt || hike.UtcOffsetMinutes is not { } offset)
        {
            return null;
        }

        return startedAt.AddMinutes(offset);
    }
}
