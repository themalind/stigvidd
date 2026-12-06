// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;

namespace UnitTests.ServiceTests;

public class HikeCountConditionTests
{
    private static readonly DateTime Saved = new(2026, 12, 1, 12, 0, 0, DateTimeKind.Utc);

    private static AchievementHikeFact Hike(decimal km)
    {
        return new AchievementHikeFact(1, km, null, null, DateOnly.FromDateTime(Saved), Saved);
    }

    [Fact]
    public void Progress_JustUnderTheTarget_IsNotReached()
    {
        var progress = new HikeCountCondition(3, 0.5m).Progress([Hike(1m), Hike(1m)]);

        progress.Should().Be(new AchievementProgress(2, 3));
        progress.Reached.Should().BeFalse();
    }

    [Fact]
    public void Progress_OnTheTarget_IsReached()
    {
        new HikeCountCondition(3, 0.5m).Progress([Hike(1m), Hike(1m), Hike(1m)]).Reached.Should().BeTrue();
    }

    [Fact]
    public void Progress_CountsAHikeOfExactlyTheMinimum_ButNotOneJustUnder()
    {
        new HikeCountCondition(5, 0.5m).Progress([Hike(0.5m), Hike(0.499m)]).Current.Should().Be(1);
    }

    [Fact]
    public void Progress_CountsRepeatsOfTheSameRoute()
    {
        new HikeCountCondition(5, 0.5m).Progress([Hike(2m), Hike(2m), Hike(2m)]).Current.Should().Be(3);
    }
}
