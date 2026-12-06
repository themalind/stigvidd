// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;

namespace UnitTests.ServiceTests;

public class SinceConditionTests
{
    private static readonly DateTime Since = new(2026, 12, 3, 0, 0, 0, DateTimeKind.Utc);

    private static AchievementHikeFact Hike(decimal km, DateTime? startedAt = null, DateTime? savedAt = null)
    {
        var saved = savedAt ?? Since.AddDays(5);
        return new AchievementHikeFact(1, km, startedAt, 60, DateOnly.FromDateTime(saved), saved);
    }

    [Fact]
    public void Progress_CountsOnlyHikesStartedFromThen()
    {
        var progress = new SinceCondition(new TotalKmCondition(10m), Since).Progress(
        [
            Hike(3m, startedAt: Since.AddMinutes(-1)),
            Hike(4m, startedAt: Since),
        ]);

        progress.Should().Be(new AchievementProgress(4m, 10m));
    }

    [Fact]
    public void Progress_DatesAHikeWithoutTimesByWhenItWasSaved()
    {
        var progress = new SinceCondition(new TotalKmCondition(10m), Since).Progress(
        [
            Hike(3m, savedAt: Since.AddDays(-1)),
            Hike(4m, savedAt: Since.AddDays(1)),
        ]);

        progress.Current.Should().Be(4m);
    }

    [Fact]
    public void Progress_WrapsAnyCondition()
    {
        var progress = new SinceCondition(new HikeCountCondition(2, 0.5m), Since).Progress(
        [
            Hike(1m, startedAt: Since.AddDays(-1)),
            Hike(1m, startedAt: Since.AddDays(1)),
        ]);

        progress.Should().Be(new AchievementProgress(1, 2));
    }
}
