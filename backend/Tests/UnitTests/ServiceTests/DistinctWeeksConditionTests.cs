// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;

namespace UnitTests.ServiceTests;

public class DistinctWeeksConditionTests
{
    private static AchievementHikeFact StartedUtc(DateTime started, int offsetMinutes = 0)
    {
        return new AchievementHikeFact(1, 3m, started, offsetMinutes, DateOnly.FromDateTime(started), started);
    }

    private static DateTime Utc(int year, int month, int day, int hour = 12, int minute = 0)
    {
        return new DateTime(year, month, day, hour, minute, 0, DateTimeKind.Utc);
    }

    [Fact]
    public void Progress_JustUnderTheTarget_IsNotReached()
    {
        var progress = new DistinctWeeksCondition(4).Progress(
            [StartedUtc(Utc(2026, 11, 2)), StartedUtc(Utc(2026, 11, 9)), StartedUtc(Utc(2026, 11, 16))]);

        progress.Should().Be(new AchievementProgress(3, 4));
    }

    [Fact]
    public void Progress_OnTheTarget_IsReached_EvenWithWeeksBetweenLeftOut()
    {
        new DistinctWeeksCondition(4).Progress(
        [
            StartedUtc(Utc(2026, 1, 5)),
            StartedUtc(Utc(2026, 3, 2)),
            StartedUtc(Utc(2026, 6, 1)),
            StartedUtc(Utc(2026, 11, 2)),
        ]).Reached.Should().BeTrue();
    }

    [Fact]
    public void SeveralHikesInOneWeek_CountOnce()
    {
        new DistinctWeeksCondition(4).Progress(
            [StartedUtc(Utc(2026, 11, 2)), StartedUtc(Utc(2026, 11, 4)), StartedUtc(Utc(2026, 11, 8))]).Current.Should().Be(1);
    }

    [Fact]
    public void TheWeekIsTheWalkersOwn_SoSundayNightUtcCanBeMondayLocally()
    {
        // keep-comment: Sunday 2026-11-08 23:30 UTC is Monday 00:30 at UTC+1, the next ISO week
        new DistinctWeeksCondition(4).Progress(
            [StartedUtc(Utc(2026, 11, 2)), StartedUtc(Utc(2026, 11, 8, 23, 30), offsetMinutes: 60)]).Current.Should().Be(2);
    }

    [Fact]
    public void TheIsoWeekThatSpansNewYear_IsOneWeek()
    {
        // keep-comment: 2026-12-31 and 2027-01-01 are both in ISO week 53 of 2026
        new DistinctWeeksCondition(4).Progress(
            [StartedUtc(Utc(2026, 12, 31)), StartedUtc(Utc(2027, 1, 1))]).Current.Should().Be(1);
    }

    [Fact]
    public void AHikeWithoutTimes_NeverCounts()
    {
        var saved = Utc(2026, 11, 2);
        new DistinctWeeksCondition(4).Progress([new AchievementHikeFact(1, 3m, null, null, DateOnly.FromDateTime(saved), saved)])
            .Current.Should().Be(0);
    }
}
