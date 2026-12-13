// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;

namespace UnitTests.ServiceTests;

public class StartTimeConditionTests
{
    private static readonly StartTimeCondition Morning = new(new TimeOnly(4, 0), new TimeOnly(7, 0), 1);
    private static readonly StartTimeCondition Evening = new(new TimeOnly(20, 0), new TimeOnly(0, 0), 1);

    private static AchievementHikeFact StartedUtc(int hour, int minute, int? offsetMinutes = 0)
    {
        var started = new DateTime(2026, 12, 10, hour, minute, 0, DateTimeKind.Utc);
        return new AchievementHikeFact(1, 3m, started, offsetMinutes, DateOnly.FromDateTime(started), started.AddHours(2));
    }

    [Theory]
    [InlineData(3, 59, false)]
    [InlineData(4, 0, true)]
    [InlineData(6, 59, true)]
    [InlineData(7, 0, false)]
    public void Morning_StartsFromFourUpToSeven(int hour, int minute, bool reached)
    {
        Morning.Progress([StartedUtc(hour, minute)]).Reached.Should().Be(reached);
    }

    [Theory]
    [InlineData(19, 59, false)]
    [InlineData(20, 0, true)]
    [InlineData(23, 59, true)]
    [InlineData(0, 0, false)]
    public void Evening_StartsFromEightUpToMidnight(int hour, int minute, bool reached)
    {
        Evening.Progress([StartedUtc(hour, minute)]).Reached.Should().Be(reached);
    }

    [Theory]
    [InlineData(23, 59, false)]
    [InlineData(0, 0, true)]
    [InlineData(3, 59, true)]
    [InlineData(4, 0, false)]
    public void Night_StartsFromMidnightUpToFour(int hour, int minute, bool reached)
    {
        new StartTimeCondition(new TimeOnly(0, 0), new TimeOnly(4, 0), 1).Progress([StartedUtc(hour, minute)]).Reached.Should().Be(reached);
    }

    [Fact]
    public void TheTimeIsTheWalkersOwn_NotUtc()
    {
        // keep-comment: 05:30 UTC is 07:30 at UTC+2, too late for a morning; 04:30 UTC is 06:30 there
        Morning.Progress([StartedUtc(5, 30, offsetMinutes: 120)]).Reached.Should().BeFalse();
        Morning.Progress([StartedUtc(4, 30, offsetMinutes: 120)]).Reached.Should().BeTrue();
    }

    [Fact]
    public void AStartJustAfterLocalMidnight_IsNoLongerEvening_ThoughItIsInUtc()
    {
        // keep-comment: 21:59 UTC is 23:59 at UTC+2; 22:00 UTC is 00:00 the next day there
        Evening.Progress([StartedUtc(21, 59, offsetMinutes: 120)]).Reached.Should().BeTrue();
        Evening.Progress([StartedUtc(22, 0, offsetMinutes: 120)]).Reached.Should().BeFalse();
    }

    [Fact]
    public void AStartJustBeforeLocalMidnight_IsEvening_ThoughUtcIsAlreadyTheNextDay()
    {
        // keep-comment: 00:30 UTC is 19:30 the day before at UTC-5, before evening; 01:30 UTC is 20:30 there
        Evening.Progress([StartedUtc(0, 30, offsetMinutes: -300)]).Reached.Should().BeFalse();
        Evening.Progress([StartedUtc(1, 30, offsetMinutes: -300)]).Reached.Should().BeTrue();
    }

    [Fact]
    public void AHikeWithoutTimes_NeverCounts()
    {
        var saved = new DateTime(2026, 12, 10, 5, 0, 0, DateTimeKind.Utc);
        var withoutTimes = new AchievementHikeFact(1, 3m, null, null, DateOnly.FromDateTime(saved), saved);

        Morning.Progress([withoutTimes]).Current.Should().Be(0);
    }

    [Fact]
    public void AHikeWithoutAUtcOffset_NeverCounts_SinceItsLocalTimeIsUnknown()
    {
        Morning.Progress([StartedUtc(5, 0, offsetMinutes: null)]).Current.Should().Be(0);
    }

    [Fact]
    public void AHikeThatCountsNoKm_GivesNothingForItsHourWeekSeasonOrDay()
    {
        var started = new DateTime(2026, 12, 24, 5, 0, 0, DateTimeKind.Utc);
        var duplicate = new AchievementHikeFact(1, 0m, started, 0, DateOnly.FromDateTime(started), started);
        IAchievementCondition[] conditions =
            [Morning, new DistinctWeeksCondition(1), new AllSeasonsCondition(), new StartDayCondition(SwedishHolidays.IsChristmas)];

        conditions.Should().AllSatisfy(condition => condition.Progress([duplicate]).Current.Should().Be(0));
        conditions.Should().AllSatisfy(condition => condition.Progress([duplicate with { CountedKm = 1m }]).Current.Should().Be(1));
    }

    [Fact]
    public void Progress_CountsTheHikesInTheWindow_TowardsTheTarget()
    {
        var progress = new StartTimeCondition(new TimeOnly(4, 0), new TimeOnly(7, 0), 10)
            .Progress([StartedUtc(5, 0), StartedUtc(6, 0), StartedUtc(12, 0)]);

        progress.Should().Be(new AchievementProgress(2, 10));
    }
}
