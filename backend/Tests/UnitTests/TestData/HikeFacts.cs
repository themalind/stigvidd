// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace UnitTests.TestData;

public static class HikeFacts
{
    private static readonly DateTime Saved = new(2026, 12, 1, 12, 0, 0, DateTimeKind.Utc);

    // keep-comment: a hike saved without times
    public static AchievementHikeFact Hike(decimal km)
    {
        return Hike(km, Saved);
    }

    public static AchievementHikeFact Hike(decimal km, DateTime saved)
    {
        return new AchievementHikeFact(km, null, null, null, saved, DateOnly.FromDateTime(saved));
    }

    public static AchievementFacts Hiked(params AchievementHikeFact[] hikes)
    {
        return AchievementFacts.None with { Hikes = hikes };
    }

    public static AchievementHikeFact StartedUtc(DateTime started, int? offsetMinutes = 0)
    {
        return new AchievementHikeFact(3m, started, started, offsetMinutes, started, DateOnly.FromDateTime(started.AddMinutes(offsetMinutes ?? 0)));
    }
}
