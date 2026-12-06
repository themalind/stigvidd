// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;

namespace UnitTests.ServiceTests;

public class AchievementEvaluatorTests
{
    private const int UserId = 7;
    private static readonly DateTime Now = new(2026, 12, 5, 18, 0, 0, DateTimeKind.Utc);

    private static readonly AchievementDefinition[] Catalog =
    [
        new("distance.total.1", "distance-total", new TotalKmCondition(1m)),
        new("distance.total.5", "distance-total", new TotalKmCondition(5m)),
        new("distance.total.10", "distance-total", new TotalKmCondition(10m)),
    ];

    private static AchievementHikeFact Hike(decimal km)
    {
        return new AchievementHikeFact(1, km, null, null, DateOnly.FromDateTime(Now), Now);
    }

    [Fact]
    public void NewlyUnlocked_GivesEveryBadgeReachedThatIsNotUnlockedYet()
    {
        var unlocked = AchievementEvaluator.NewlyUnlocked(Catalog, [Hike(2m), Hike(4m)], new HashSet<string> { "distance.total.1" }, UserId, Now, backdated: false);

        unlocked.Select(a => a.Key).Should().Equal("distance.total.5");
    }

    [Fact]
    public void NewlyUnlocked_RecordsWhoWhenTheKmAndHow()
    {
        var badge = AchievementEvaluator.NewlyUnlocked(Catalog, [Hike(2m), Hike(4m)], new HashSet<string>(), UserId, Now, backdated: true)
            .Should().HaveCount(2).And.Subject.First();

        badge.UserId.Should().Be(UserId);
        badge.UnlockedAt.Should().Be(Now);
        badge.KmTotalAtUnlock.Should().Be(6m);
        badge.Backdated.Should().BeTrue();
        badge.SeenAt.Should().BeNull();
    }

    [Fact]
    public void NewlyUnlocked_WhenNothingIsReached_IsEmpty()
    {
        AchievementEvaluator.NewlyUnlocked(Catalog, [Hike(0.999m)], new HashSet<string>(), UserId, Now, backdated: false)
            .Should().BeEmpty();
    }
}
