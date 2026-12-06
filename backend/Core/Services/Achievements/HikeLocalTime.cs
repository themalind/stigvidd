// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Services.Achievements;

public static class HikeLocalTime
{
    // keep-comment: the walker's clock time at the start; null without times or without the phone's UTC offset
    public static DateTime? StartOf(AchievementHikeFact hike)
    {
        if (hike.StartedAt is not { } startedAt || hike.UtcOffsetMinutes is not { } offset)
        {
            return null;
        }

        return startedAt.AddMinutes(offset);
    }
}
