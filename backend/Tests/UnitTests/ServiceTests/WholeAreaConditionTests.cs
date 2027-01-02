// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using static UnitTests.TestData.TrailFacts;

namespace UnitTests.ServiceTests;

public class WholeAreaConditionTests
{
    [Fact]
    public void Progress_CountsTheAreasOwnTrails()
    {
        var progress = new WholeAreaCondition(Area(10, 1, 2)).Progress(Walked(Lap(1), Lap(1), Lap(3)));

        progress.Should().Be(new AchievementProgress(1, 2));
        progress.Reached.Should().BeFalse();
    }

    [Fact]
    public void Progress_WithEveryTrailCompleted_IsReached()
    {
        new WholeAreaCondition(Area(10, 1, 2)).Progress(Walked(Lap(1), Lap(2))).Reached.Should().BeTrue();
    }

    [Fact]
    public void AnAreaWithoutTrails_IsNeitherReachedNorReachable()
    {
        var empty = new WholeAreaCondition(Area(10));

        empty.Progress(Walked(Lap(1))).Reached.Should().BeFalse();
        empty.IsReachable(AchievementFacts.None).Should().BeFalse();
    }

    [Fact]
    public void AnAreaWithATrail_IsReachable()
    {
        new WholeAreaCondition(Area(10, 1)).IsReachable(AchievementFacts.None).Should().BeTrue();
    }
}
