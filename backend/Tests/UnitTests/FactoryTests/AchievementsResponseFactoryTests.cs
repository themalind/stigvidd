// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data.Entities;
using Infrastructure.Enums;
using WebDataContracts.Enums;
using WebDataContracts.ResponseModels.Achievement;
using static UnitTests.TestData.HikeFacts;
using static UnitTests.TestData.TrailFacts;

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

    private static AchievementResponse Single(AchievementStatus status, AchievementFacts? facts = null)
    {
        return new AchievementsResponseFactory().Create([status], facts ?? AchievementFacts.None).Achievements.Should().ContainSingle().Which;
    }

    [Fact]
    public void TheResponse_CarriesTheTotalKm()
    {
        new AchievementsResponseFactory().Create([], Hiked(Hike(100.5m), Hike(26.9m))).TotalKm.Should().Be(127.4m);
    }

    [Fact]
    public void AMonthWhoseHikesCountNoKm_IsLeftOut()
    {
        new AchievementsResponseFactory().Create([], Hiked(Hike(0m))).KmPerMonth.Should().BeEmpty();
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
        var months = new AchievementsResponseFactory().Create([], Hiked(hikes)).KmPerMonth;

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
        Single(new AchievementStatus(Plain, null, HalfWay)).TargetKm.Should().Be(10m);
        Single(new AchievementStatus(Plain, UnlockedBadge(Plain.Key), null)).TargetKm.Should().Be(10m);
    }

    [Fact]
    public void ABadgeThatIsNoDistanceMilestone_HasNoTargetKm()
    {
        Single(new AchievementStatus(Count, null, new AchievementProgress(2m, 5m))).TargetKm.Should().BeNull();
    }

    [Fact]
    public void ASecretBadge_HidesItsTargetKm_UntilUnlocked()
    {
        Single(new AchievementStatus(Secret, null, null)).TargetKm.Should().BeNull();
        Single(new AchievementStatus(Secret, UnlockedBadge(Secret.Key), null)).TargetKm.Should().Be(1m);
    }

    [Fact]
    public void ASecretBadge_HidesItsTitle_UntilUnlocked()
    {
        Single(new AchievementStatus(Secret, null, null)).TitleKey.Should().BeNull();
        Single(new AchievementStatus(Secret, UnlockedBadge(Secret.Key), null)).TitleKey.Should().Be("time.morning.1");
    }

    [Fact]
    public void ALockedBadge_HasItsProgressAndNoUnlock()
    {
        var badge = Single(new AchievementStatus(Plain, null, HalfWay));

        badge.Key.Should().Be("distance.total.10");
        badge.IconKey.Should().Be("distance-total");
        badge.Secret.Should().BeFalse();
        badge.UnlockedAt.Should().BeNull();
        badge.KmTotalAtUnlock.Should().BeNull();
        badge.Backdated.Should().BeFalse();
        badge.Progress.Should().BeEquivalentTo(new AchievementProgressResponse { Current = 5m, Target = 10m, Seasons = null, LatestWeek = null, Areas = null });
        badge.Area.Should().BeNull();
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void AnAreaBadge_ListsItsTrailsWithThoseCompleted_LockedOrUnlocked(bool isUnlocked)
    {
        // Arrange
        var whole = new AchievementDefinition("area.complete.17", "area-complete", new WholeAreaCondition(Area(17, 1, 2)));

        // Act
        var badge = Single(new AchievementStatus(whole, isUnlocked ? UnlockedBadge(whole.Key) : null, null), Walked(Lap(2)));

        // Assert
        badge.Area.Should().BeEquivalentTo(
            new AchievementAreaResponse
            {
                Name = "Area 17",
                Trails =
                [
                    new AchievementTrailResponse { Identifier = "trail-1", Name = "Trail 1", LengthKm = 3m, Completed = false },
                    new AchievementTrailResponse { Identifier = "trail-2", Name = "Trail 2", LengthKm = 3m, Completed = true },
                ],
            },
            options => options.WithStrictOrdering());
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public void ABox_ListsItsTrailsWithThoseWalkedInOneHike_LockedOrUnlocked(bool isUnlocked)
    {
        // Arrange
        var box = new AchievementDefinition("oneshot.easy.short", "oneshot", new OneHikeBoxCondition(new TrailBox(Classification.Easy, 0m, 5m)));
        var facts = AchievementFacts.None with
        {
            Trails = [Trail(1), Trail(2), Trail(3), Trail(4, 5m)],
            CompletedTrails = [Lap(2), Lap(3) with { SingleHike = false }],
        };

        // Act
        var badge = Single(new AchievementStatus(box, isUnlocked ? UnlockedBadge(box.Key) : null, null), facts);

        // Assert
        badge.BoxTrails.Should().NotBeNull();
        badge.BoxTrails.Select(t => (t.Identifier, t.Completed)).Should().Equal(("trail-1", false), ("trail-2", true), ("trail-3", false));
    }

    [Fact]
    public void ALockedSecretBox_DoesNotListItsTrails()
    {
        var box = new AchievementDefinition("oneshot.easy.extreme", "oneshot", new OneHikeBoxCondition(new TrailBox(Classification.Easy, 30m, null)), Secret: true);

        Single(new AchievementStatus(box, null, null), AchievementFacts.None with { Trails = [Trail(1, 30m)] }).BoxTrails.Should().BeNull();
    }

    [Fact]
    public void ALockedVisitedAreasBadge_NamesTheAreas()
    {
        var visited = new AchievementDefinition("areas.visited.3", "areas-visited", new VisitedAreasCondition(3));

        var badge = Single(new AchievementStatus(visited, null, new AchievementProgress(1m, 3m, Areas: ["Area 17"])));

        badge.Progress.Should().NotBeNull();
        badge.Progress.Areas.Should().Equal("Area 17");
    }

    [Fact]
    public void ALockedWeeksBadge_GivesTheLatestWeekCounted()
    {
        var weeks = new AchievementDefinition("weeks.4", "weeks", new DistinctWeeksCondition(4));
        var monday = new DateOnly(2026, 12, 28);

        var badge = Single(new AchievementStatus(weeks, null, new AchievementProgress(3m, 4m, LatestWeek: monday)));

        badge.Progress.Should().NotBeNull();
        badge.Progress.LatestWeek.Should().Be(monday);
    }

    [Fact]
    public void ALockedSeasonsBadge_NamesTheSeasonsWalked()
    {
        var seasons = new AchievementDefinition("seasons.all", "seasons-all", new AllSeasonsCondition());

        var badge = Single(new AchievementStatus(seasons, null, new AchievementProgress(2m, 4m, [Season.Winter, Season.Spring])));

        badge.Progress.Should().NotBeNull();
        badge.Progress.Seasons.Should().Equal(Season.Winter, Season.Spring);
    }

    [Fact]
    public void AnUnlockedBadge_HasItsUnlockAndNoProgress()
    {
        var badge = Single(new AchievementStatus(Plain, UnlockedBadge(Plain.Key), HalfWay));

        badge.UnlockedAt.Should().Be(Unlocked);
        badge.KmTotalAtUnlock.Should().Be(12.5m);
        badge.Backdated.Should().BeTrue();
        badge.Progress.Should().BeNull();
    }

    [Fact]
    public void ALockedSecretBadge_HidesItsProgress()
    {
        var badge = Single(new AchievementStatus(Secret, null, new AchievementProgress(0m, 1m)));

        badge.Secret.Should().BeTrue();
        badge.Progress.Should().BeNull();
    }

    [Fact]
    public void AnUnlockedSecretBadge_ShowsItsUnlock()
    {
        var badge = Single(new AchievementStatus(Secret, UnlockedBadge(Secret.Key), null));

        badge.UnlockedAt.Should().Be(Unlocked);
    }
}
