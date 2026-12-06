// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;

namespace UnitTests.ServiceTests;

public class StartDayConditionTests
{
    private static readonly StartDayCondition Christmas = new(SwedishHolidays.IsChristmas);

    private static AchievementHikeFact StartedUtc(int month, int day, int hour, int offsetMinutes = 60)
    {
        var started = new DateTime(2026, month, day, hour, 30, 0, DateTimeKind.Utc);
        return new AchievementHikeFact(1, 3m, started, offsetMinutes, DateOnly.FromDateTime(started), started);
    }

    [Fact]
    public void AHikeOnTheDay_ReachesIt()
    {
        Christmas.Progress([StartedUtc(12, 25, 12)]).Should().Be(new AchievementProgress(1, 1));
    }

    [Fact]
    public void AHikeTheDayBefore_DoesNot()
    {
        Christmas.Progress([StartedUtc(12, 23, 12)]).Should().Be(new AchievementProgress(0, 1));
    }

    [Fact]
    public void TheDayIsTheWalkersOwn()
    {
        // keep-comment: 2026-12-23 23:30 UTC is 00:30 on Christmas Eve at UTC+1; 2026-12-26 23:30 UTC is already the 27th
        Christmas.Progress([StartedUtc(12, 23, 23)]).Reached.Should().BeTrue();
        Christmas.Progress([StartedUtc(12, 26, 23)]).Reached.Should().BeFalse();
    }

    [Fact]
    public void AHikeWithoutTimes_NeverCounts()
    {
        var saved = new DateTime(2026, 12, 24, 12, 0, 0, DateTimeKind.Utc);
        Christmas.Progress([new AchievementHikeFact(1, 3m, null, null, DateOnly.FromDateTime(saved), saved)]).Reached.Should().BeFalse();
    }
}
