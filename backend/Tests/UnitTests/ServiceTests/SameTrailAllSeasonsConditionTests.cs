// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using WebDataContracts.Enums;
using static UnitTests.TestData.TrailFacts;

namespace UnitTests.ServiceTests;

public class SameTrailAllSeasonsConditionTests
{
    private static readonly SameTrailAllSeasonsCondition Condition = new();

    [Fact]
    public void Progress_IsTheSeasonsOfTheTrailWithTheMost_NotOfAllTogether()
    {
        var progress = Condition.Progress(Walked(Lap(1, month: 1), Lap(1, month: 7), Lap(1, month: 4), Lap(2, month: 10)));

        progress.Should().BeEquivalentTo(
            new AchievementProgress(3, 4, [Season.Winter, Season.Spring, Season.Summer]),
            options => options.WithStrictOrdering());
        progress.Reached.Should().BeFalse();
    }

    [Fact]
    public void Progress_WithOneTrailInAllFour_IsReached()
    {
        Condition.Progress(Walked(Lap(1, month: 12), Lap(1, month: 3), Lap(1, month: 6), Lap(1, month: 9))).Reached.Should().BeTrue();
    }

    [Fact]
    public void Progress_BeforeTheFirstCompletedTrail_HasNoSeason()
    {
        var progress = Condition.Progress(AchievementFacts.None);

        progress.Current.Should().Be(0);
        progress.Seasons.Should().BeEmpty();
    }

    [Theory]
    [InlineData(0, false)]
    [InlineData(1, true)]
    public void IsReachable_OnceThereIsATrail(int trailCount, bool reachable)
    {
        Condition.IsReachable(AchievementFacts.None with { Trails = Trails(trailCount) }).Should().Be(reachable);
    }
}
