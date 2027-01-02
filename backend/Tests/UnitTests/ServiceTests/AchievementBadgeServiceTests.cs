// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data.Entities;
using Infrastructure.Enums;
using Moq;
using WebDataContracts.RequestModels.Achievement;
using static UnitTests.TestData.HikeFacts;
using UnitTests.TestData;
using static UnitTests.TestData.TrailFacts;

namespace UnitTests.ServiceTests;

public class AchievementBadgeServiceTests
{
    private const int UserId = 7;
    private static readonly DateTime Now = new(2026, 12, 5, 18, 0, 0, DateTimeKind.Utc);

    private readonly Mock<IUserRepository> _users = new();
    private readonly Mock<IAchievementSettingsRepository> _settings = new();
    private readonly Mock<IUserAchievementRepository> _achievements = new();

    public AchievementBadgeServiceTests()
    {
        _users.Setup(r => r.GetUserIdByIdentifierAsync("me", It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.Success(UserId));
        SettingsAre(RepositoryResult<UserAchievementSettings>.Success(new UserAchievementSettings { UserId = UserId, Enabled = true }));
        FactsAre(AchievementFacts.None);
        _achievements.Setup(r => r.GetUnlockedAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync([]);
    }

    private void FactsAre(AchievementFacts facts)
    {
        _achievements.Setup(r => r.GetFactsAsync(UserId, It.IsAny<int[]>(), It.IsAny<CancellationToken>())).ReturnsAsync(facts);
    }

    private void SettingsAre(RepositoryResult<UserAchievementSettings> settings)
    {
        _settings.Setup(r => r.GetAsync(UserId, It.IsAny<CancellationToken>())).ReturnsAsync(settings);
    }

    private AchievementBadgeService Build()
    {
        return new AchievementBadgeService(_users.Object, _settings.Object, _achievements.Object, Utilities.MockFactory.UserBlockServiceHiding().Object, new AchievementsResponseFactory(), new FixedClock(Now));
    }

    private static UserAchievement Unlocked(string key, DateTime? seenAt = null)
    {
        return new UserAchievement { UserId = UserId, Key = key, UnlockedAt = Now.AddDays(-1), SeenAt = seenAt };
    }

    [Fact]
    public async Task Get_WhenEveryBadgeCanBeReached_GivesTheWholeCatalog()
    {
        // Arrange
        var areas = Enumerable.Range(1, 20).Select(id => Area(id, id)).ToList();
        decimal[] lengths = [3m, 7m, 12m, 17m, 25m, 35m];
        Classification[] difficulties = [Classification.Easy, Classification.Medium, Classification.Hard];
        var trailInEachBox = lengths.SelectMany(length => difficulties.Select(difficulty => Trail(1, length, difficulty)));
        var walks = Enumerable.Range(1, 10).Select(id => WalkFacts.Walk(id, author: id + 1)).ToList();
        FactsAre(AchievementFacts.None with { Trails = [.. Trails(100), .. trailInEachBox], Areas = areas, PublishedWalks = walks });

        // Act
        var result = await Build().GetAsync("me", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        result.Value.Should().NotBeNull();
        result.Value.Achievements.Select(a => a.Key).Should().Equal(AchievementCatalog.For(areas).Select(d => d.Key));
    }

    [Fact]
    public async Task Get_LeavesOutALockedBadgeNobodyCanReach_ButKeepsAnUnlockedOne()
    {
        // Arrange
        FactsAre(AchievementFacts.None with { Trails = Trails(3), Areas = [Area(1), Area(2)] });
        _achievements.Setup(r => r.GetUnlockedAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync([Unlocked("area.complete.2"), Unlocked("trails.distinct.5")]);

        // Act
        var result = await Build().GetAsync("me", TestContext.Current.CancellationToken);

        // Assert
        result.Value.Should().NotBeNull();
        var keys = result.Value.Achievements.Select(a => a.Key).ToList();
        keys.Should().Contain(["trails.distinct.3", "trails.distinct.5", "area.complete.2"]);
        keys.Should().NotContain(["trails.distinct.10", "area.complete.1", "areas.visited.3"]);
    }

    [Fact]
    public async Task GetAndUnseen_WhenOff_AreEmptyAndReadNoBadges()
    {
        // Arrange
        SettingsAre(RepositoryResult<UserAchievementSettings>.Success(new UserAchievementSettings { UserId = UserId, Enabled = false }));

        // Act
        var all = await Build().GetAsync("me", TestContext.Current.CancellationToken);
        var unseen = await Build().GetUnseenAsync("me", TestContext.Current.CancellationToken);

        // Assert
        all.Value.Should().NotBeNull();
        all.Value.Achievements.Should().BeEmpty();
        unseen.Value.Should().NotBeNull();
        unseen.Value.Achievements.Should().BeEmpty();
        _achievements.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task GetAndUnseen_WhenNeverTurnedOn_AreEmpty()
    {
        // Arrange
        SettingsAre(RepositoryResult<UserAchievementSettings>.NotFound());

        // Act
        var all = await Build().GetAsync("me", TestContext.Current.CancellationToken);
        var unseen = await Build().GetUnseenAsync("me", TestContext.Current.CancellationToken);

        // Assert
        all.Value.Should().NotBeNull();
        all.Value.Achievements.Should().BeEmpty();
        unseen.Value.Should().NotBeNull();
        unseen.Value.Achievements.Should().BeEmpty();
    }

    [Fact]
    public async Task Unseen_LeavesOutTheSeenAndKeysTheCatalogDoesNotHave()
    {
        // Arrange
        _achievements.Setup(r => r.GetUnlockedAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync([Unlocked("distance.total.1"), Unlocked("distance.total.5", seenAt: Now), Unlocked("retired.badge")]);

        // Act
        var result = await Build().GetUnseenAsync("me", TestContext.Current.CancellationToken);

        // Assert
        result.Value.Should().NotBeNull();
        result.Value.Achievements.Select(a => a.Key).Should().Equal("distance.total.1");
    }

    [Fact]
    public async Task MarkSeen_StampsTheClocksTime()
    {
        // Act
        var result = await Build().MarkSeenAsync("me", new MarkAchievementsSeenRequest { Keys = ["distance.total.1"] }, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        _achievements.Verify(r => r.MarkSeenAsync(UserId, It.Is<IReadOnlyCollection<string>>(k => k.Single() == "distance.total.1"), Now, It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task EveryAction_WhenTheUserIsUnknown_IsNotFound()
    {
        // Arrange
        _users.Setup(r => r.GetUserIdByIdentifierAsync("me", It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.NotFound());
        var service = Build();
        var ctoken = TestContext.Current.CancellationToken;

        // Act + Assert
        ShouldFailWith(await service.GetAsync("me", ctoken), 404);
        ShouldFailWith(await service.GetUnseenAsync("me", ctoken), 404);
        ShouldFailWith(await service.MarkSeenAsync("me", new MarkAchievementsSeenRequest { Keys = ["x.y"] }, ctoken), 404);
    }

    [Fact]
    public async Task GetAndUnseen_CarryTheCountedKmOfEveryHike()
    {
        // Arrange
        FactsAre(Hiked(Hike(100.5m), Hike(26.9m)));
        var ctoken = TestContext.Current.CancellationToken;

        // Act
        var all = await Build().GetAsync("me", ctoken);
        var unseen = await Build().GetUnseenAsync("me", ctoken);

        // Assert
        all.Value.Should().NotBeNull();
        all.Value.TotalKm.Should().Be(127.4m);
        unseen.Value.Should().NotBeNull();
        unseen.Value.TotalKm.Should().Be(127.4m);
    }
}
