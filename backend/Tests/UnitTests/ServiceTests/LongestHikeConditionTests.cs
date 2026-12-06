// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;

namespace UnitTests.ServiceTests;

public class LongestHikeConditionTests
{
    private static readonly DateTime Saved = new(2026, 12, 1, 12, 0, 0, DateTimeKind.Utc);

    private static AchievementHikeFact Hike(decimal km)
    {
        return new AchievementHikeFact(1, km, null, null, DateOnly.FromDateTime(Saved), Saved);
    }

    [Fact]
    public void Progress_JustUnderTheTarget_IsNotReached()
    {
        var progress = new LongestHikeCondition(10m).Progress([Hike(2m), Hike(9.999m)]);

        progress.Should().Be(new AchievementProgress(9.999m, 10m));
        progress.Reached.Should().BeFalse();
    }

    [Fact]
    public void Progress_OnTheTarget_IsReached()
    {
        new LongestHikeCondition(10m).Progress([Hike(10m), Hike(2m)]).Reached.Should().BeTrue();
    }

    [Fact]
    public void Progress_NeverAddsUpHikes()
    {
        new LongestHikeCondition(10m).Progress([Hike(6m), Hike(6m)]).Should().Be(new AchievementProgress(6m, 10m));
    }

    [Fact]
    public void Progress_WithoutHikes_IsZeroOfTheTarget()
    {
        new LongestHikeCondition(1m).Progress([]).Should().Be(new AchievementProgress(0m, 1m));
    }
}
