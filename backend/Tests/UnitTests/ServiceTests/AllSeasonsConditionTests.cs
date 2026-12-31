// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using UnitTests.TestData;
using WebDataContracts.Enums;

namespace UnitTests.ServiceTests;

public class AllSeasonsConditionTests
{
    private static AchievementHikeFact StartedUtc(int year, int month, int day, int hour = 12, int minute = 0, int offsetMinutes = 0)
    {
        return HikeFacts.StartedUtc(new DateTime(year, month, day, hour, minute, 0, DateTimeKind.Utc), offsetMinutes);
    }

    [Fact]
    public void Progress_ThreeSeasons_NamesThemInOrder_AndIsNotReached()
    {
        var progress = new AllSeasonsCondition().Progress(
            [StartedUtc(2026, 7, 10), StartedUtc(2026, 1, 10), StartedUtc(2026, 10, 10), StartedUtc(2026, 7, 11)]);

        progress.Should().BeEquivalentTo(
            new AchievementProgress(3, 4, [Season.Winter, Season.Summer, Season.Autumn]),
            options => options.WithStrictOrdering());
        progress.Reached.Should().BeFalse();
    }

    [Fact]
    public void Progress_AllFour_IsReached_InAnyYears()
    {
        new AllSeasonsCondition().Progress(
            [StartedUtc(2024, 12, 1), StartedUtc(2025, 5, 31), StartedUtc(2026, 6, 1), StartedUtc(2027, 11, 30)]).Reached.Should().BeTrue();
    }

    [Theory]
    [InlineData(2, 12, 1)]
    [InlineData(3, 5, 1)]
    [InlineData(6, 8, 1)]
    [InlineData(9, 11, 1)]
    [InlineData(11, 12, 2)]
    [InlineData(2, 3, 2)]
    public void TheSeasonEdges_FallBetweenTheRightMonths(int firstMonth, int secondMonth, int seasons)
    {
        new AllSeasonsCondition().Progress([StartedUtc(2026, firstMonth, 15), StartedUtc(2026, secondMonth, 15)])
            .Current.Should().Be(seasons);
    }

    [Fact]
    public void TheSeasonIsTheWalkersOwn()
    {
        // keep-comment: 2026-11-30 23:30 UTC is 1 December, winter, at UTC+1
        new AllSeasonsCondition().Progress(
            [StartedUtc(2026, 1, 15), StartedUtc(2026, 11, 30, 23, 30, offsetMinutes: 60)]).Current.Should().Be(1);
    }

    [Fact]
    public void AHikeWithoutTimes_NeverCounts()
    {
        var saved = new DateTime(2026, 7, 1, 12, 0, 0, DateTimeKind.Utc);
        new AllSeasonsCondition().Progress([HikeFacts.Hike(3m, saved)])
            .Current.Should().Be(0);
    }
}
