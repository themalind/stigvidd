// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using static UnitTests.TestData.HikeFacts;

namespace UnitTests.ServiceTests;

public class TotalKmConditionTests
{
    [Fact]
    public void Progress_JustUnderTheTarget_IsNotReached()
    {
        var progress = new TotalKmCondition(10m).Progress([Hike(4m), Hike(5.999m)]);

        progress.Should().Be(new AchievementProgress(9.999m, 10m));
        progress.Reached.Should().BeFalse();
    }

    [Fact]
    public void Progress_OnTheTarget_IsReached()
    {
        var progress = new TotalKmCondition(10m).Progress([Hike(4m), Hike(6m)]);

        progress.Should().Be(new AchievementProgress(10m, 10m));
        progress.Reached.Should().BeTrue();
    }

    [Fact]
    public void Progress_WithoutHikes_IsZeroOfTheTarget()
    {
        new TotalKmCondition(5m).Progress([]).Should().Be(new AchievementProgress(0m, 5m));
    }
}
