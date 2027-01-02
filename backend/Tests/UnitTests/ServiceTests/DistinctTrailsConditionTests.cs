// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using static UnitTests.TestData.TrailFacts;

namespace UnitTests.ServiceTests;

public class DistinctTrailsConditionTests
{
    private static readonly DistinctTrailsCondition Three = new(3);

    [Fact]
    public void Progress_CountsEachTrailOnce_HoweverManyLaps()
    {
        var progress = Three.Progress(Walked(Lap(1), Lap(1), Lap(2)));

        progress.Should().Be(new AchievementProgress(2, 3));
        progress.Reached.Should().BeFalse();
    }

    [Fact]
    public void Progress_WithAsManyTrailsAsItTakes_IsReached()
    {
        Three.Progress(Walked(Lap(1), Lap(2), Lap(3))).Reached.Should().BeTrue();
    }

    [Fact]
    public void IsReachable_CountsACompletedTrail_ThatIsNoLongerPublished()
    {
        Three.IsReachable(Walked(Lap(1), Lap(9)) with { Trails = Trails(2) }).Should().BeTrue();
    }

    [Theory]
    [InlineData(2, false)]
    [InlineData(3, true)]
    public void IsReachable_OnceThereAreThatManyTrails(int trailCount, bool reachable)
    {
        Three.IsReachable(AchievementFacts.None with { Trails = Trails(trailCount) }).Should().Be(reachable);
    }
}
