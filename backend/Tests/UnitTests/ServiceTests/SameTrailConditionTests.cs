// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using static UnitTests.TestData.TrailFacts;

namespace UnitTests.ServiceTests;

public class SameTrailConditionTests
{
    private static readonly SameTrailCondition Three = new(3);

    [Fact]
    public void Progress_IsTheLapsOfTheMostWalkedTrail_NotOfAllTogether()
    {
        var progress = Three.Progress(Walked(Lap(1), Lap(2), Lap(2)));

        progress.Should().Be(new AchievementProgress(2, 3));
        progress.Reached.Should().BeFalse();
    }

    [Fact]
    public void Progress_WithAsManyLapsAsItTakes_IsReached()
    {
        Three.Progress(Walked(Lap(1), Lap(1), Lap(1))).Reached.Should().BeTrue();
    }

    [Fact]
    public void Progress_LeavesOutDeletedTrails_WhichCannotBeToldApart()
    {
        var deleted = Lap(1) with { TrailId = null };

        Three.Progress(Walked(deleted, deleted, Lap(2))).Current.Should().Be(1);
    }

    [Fact]
    public void Progress_BeforeTheFirstCompletedTrail_IsZero()
    {
        Three.Progress(AchievementFacts.None).Current.Should().Be(0);
    }

    [Theory]
    [InlineData(0, false)]
    [InlineData(1, true)]
    public void IsReachable_OnceThereIsATrail(int trailCount, bool reachable)
    {
        Three.IsReachable(AchievementFacts.None with { Trails = Trails(trailCount) }).Should().Be(reachable);
    }
}
