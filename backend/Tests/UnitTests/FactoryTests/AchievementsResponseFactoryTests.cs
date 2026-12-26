// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data.Entities;
using WebDataContracts.ResponseModels.Achievement;
using static UnitTests.TestData.HikeFacts;

namespace UnitTests.FactoryTests;

public class AchievementsResponseFactoryTests
{
    private static readonly DateTime Unlocked = new(2026, 12, 6, 9, 0, 0, DateTimeKind.Utc);
    private static readonly AchievementDefinition Plain = new("distance.total.10", "distance-total", new TotalKmCondition(10m));
    private static readonly AchievementDefinition Secret = new("time.morning.1", "time-morning", new TotalKmCondition(1m), Secret: true);
    private static readonly AchievementDefinition Count = new("hikes.count.5", "hikes-count", new HikeCountCondition(5, 0.5m));
    private static readonly AchievementProgress HalfWay = new(5m, 10m);

    private static UserAchievement UnlockedBadge(string key)
    {
        return new UserAchievement { UserId = 1, Key = key, UnlockedAt = Unlocked, KmTotalAtUnlock = 12.5m, Backdated = true };
    }

    private static AchievementResponse Single(AchievementStatus status, bool showSecret)
    {
        return new AchievementsResponseFactory().Create([status], showSecret, []).Achievements.Should().ContainSingle().Which;
    }

    [Fact]
    public void TheResponse_CarriesTheTotalKm()
    {
        new AchievementsResponseFactory().Create([], showSecret: false, [Hike(100.5m), Hike(26.9m)]).TotalKm.Should().Be(127.4m);
    }

    [Fact]
    public void AMonthWhoseHikesCountNoKm_IsLeftOut()
    {
        new AchievementsResponseFactory().Create([], showSecret: false, [Hike(0m)]).KmPerMonth.Should().BeEmpty();
    }

    [Fact]
    public void TheResponse_SumsTheKmPerMonth_OldestFirst()
    {
        // Arrange
        var newYearsEve = new DateTime(2026, 12, 31, 23, 30, 0, DateTimeKind.Utc);
        AchievementHikeFact[] hikes =
        [
            StartedUtc(newYearsEve, offsetMinutes: 60),
            Hike(4m, newYearsEve),
            Hike(2.5m, newYearsEve.AddDays(-20)),
            Hike(1m, newYearsEve.AddYears(-1)),
        ];

        // Act
        var months = new AchievementsResponseFactory().Create([], showSecret: false, hikes).KmPerMonth;

        // Assert
        months.Should().BeEquivalentTo(
            [
                new MonthKmResponse { Year = 2025, Month = 12, Km = 1m },
                new MonthKmResponse { Year = 2026, Month = 12, Km = 6.5m },
                new MonthKmResponse { Year = 2027, Month = 1, Km = 3m },
            ],
            options => options.WithStrictOrdering());
    }

    [Fact]
    public void ADistanceMilestone_HasItsTargetKm_LockedOrUnlocked()
    {
        Single(new AchievementStatus(Plain, null, HalfWay), showSecret: false).TargetKm.Should().Be(10m);
        Single(new AchievementStatus(Plain, UnlockedBadge(Plain.Key), null), showSecret: false).TargetKm.Should().Be(10m);
    }

    [Fact]
    public void ABadgeThatIsNoDistanceMilestone_HasNoTargetKm()
    {
        Single(new AchievementStatus(Count, null, new AchievementProgress(2m, 5m)), showSecret: false).TargetKm.Should().BeNull();
    }

    [Fact]
    public void AHiddenSecretBadge_HidesItsTargetKm()
    {
        Single(new AchievementStatus(Secret, null, null), showSecret: false).TargetKm.Should().BeNull();
        Single(new AchievementStatus(Secret, null, null), showSecret: true).TargetKm.Should().Be(1m);
    }

    [Fact]
    public void ALockedBadge_HasItsProgressAndNoUnlock()
    {
        var badge = Single(new AchievementStatus(Plain, null, HalfWay), showSecret: false);

        badge.Key.Should().Be("distance.total.10");
        badge.IconKey.Should().Be("distance-total");
        badge.Secret.Should().BeFalse();
        badge.UnlockedAt.Should().BeNull();
        badge.KmTotalAtUnlock.Should().BeNull();
        badge.Backdated.Should().BeFalse();
        badge.Progress.Should().BeEquivalentTo(new AchievementProgressResponse { Current = 5m, Target = 10m });
    }

    [Fact]
    public void AnUnlockedBadge_HasItsUnlockAndNoProgress()
    {
        var badge = Single(new AchievementStatus(Plain, UnlockedBadge(Plain.Key), HalfWay), showSecret: false);

        badge.UnlockedAt.Should().Be(Unlocked);
        badge.KmTotalAtUnlock.Should().Be(12.5m);
        badge.Backdated.Should().BeTrue();
        badge.Progress.Should().BeNull();
    }

    [Fact]
    public void ALockedSecretBadge_HidesItsProgress()
    {
        var badge = Single(new AchievementStatus(Secret, null, new AchievementProgress(0m, 1m)), showSecret: false);

        badge.Secret.Should().BeTrue();
        badge.Progress.Should().BeNull();
    }

    [Fact]
    public void ALockedSecretBadge_ShowsItsProgress_WhenTheUserShowsSecrets()
    {
        var badge = Single(new AchievementStatus(Secret, null, new AchievementProgress(0m, 1m)), showSecret: true);

        badge.Progress.Should().NotBeNull();
    }

    [Fact]
    public void AnUnlockedSecretBadge_ShowsItsUnlock_WithSecretsHidden()
    {
        var badge = Single(new AchievementStatus(Secret, UnlockedBadge(Secret.Key), null), showSecret: false);

        badge.UnlockedAt.Should().Be(Unlocked);
    }
}
