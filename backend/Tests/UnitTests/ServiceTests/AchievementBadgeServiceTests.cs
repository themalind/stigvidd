// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using System.Linq.Expressions;
using AwesomeAssertions;
using Infrastructure.Data.Entities;
using Moq;
using WebDataContracts.RequestModels.Achievement;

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
        _users.Setup(r => r.GetUserByIdentifierAsync("me", It.IsAny<Expression<Func<User, int>>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.Success(UserId));
        SettingsAre(RepositoryResult<UserAchievementSettings>.Success(new UserAchievementSettings { UserId = UserId, Enabled = true }));
        _achievements.Setup(r => r.GetHikeFactsAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<IReadOnlyList<AchievementHikeFact>>.Success([]));
        _achievements.Setup(r => r.GetUnlockedAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<IReadOnlyList<UserAchievement>>.Success([]));
        _achievements.Setup(r => r.MarkSeenAsync(UserId, It.IsAny<IReadOnlyCollection<string>>(), It.IsAny<DateTime>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult.Success());
    }

    private void SettingsAre(RepositoryResult<UserAchievementSettings> settings)
    {
        _settings.Setup(r => r.GetAsync(UserId, It.IsAny<CancellationToken>())).ReturnsAsync(settings);
    }

    private AchievementBadgeService Build()
    {
        return new AchievementBadgeService(_users.Object, _settings.Object, _achievements.Object, new AchievementsResponseFactory(), new FixedClock());
    }

    private static UserAchievement Unlocked(string key, DateTime? seenAt = null)
    {
        return new UserAchievement { UserId = UserId, Key = key, UnlockedAt = Now.AddDays(-1), SeenAt = seenAt };
    }

    private static void ShouldFailWith(Result result, int statusCode)
    {
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(statusCode);
    }

    [Fact]
    public async Task Get_GivesEveryBadgeInTheCatalog()
    {
        var result = await Build().GetAsync("me", TestContext.Current.CancellationToken);

        result.Success.Should().BeTrue();
        result.Value.Should().NotBeNull();
        result.Value.Achievements.Select(a => a.Key).Should().Equal(AchievementCatalog.All.Select(d => d.Key));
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

        // Assert
        all.Value.Should().NotBeNull();
        all.Value.Achievements.Should().BeEmpty();
    }

    [Fact]
    public async Task Unseen_LeavesOutTheSeenAndKeysTheCatalogDoesNotHave()
    {
        // Arrange
        _achievements.Setup(r => r.GetUnlockedAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<IReadOnlyList<UserAchievement>>.Success(
                [Unlocked("distance.total.1"), Unlocked("distance.total.5", seenAt: Now), Unlocked("retired.badge")]));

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
        _users.Setup(r => r.GetUserByIdentifierAsync("me", It.IsAny<Expression<Func<User, int>>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.NotFound());
        var service = Build();
        var ctoken = TestContext.Current.CancellationToken;

        // Act + Assert
        ShouldFailWith(await service.GetAsync("me", ctoken), 404);
        ShouldFailWith(await service.GetUnseenAsync("me", ctoken), 404);
        ShouldFailWith(await service.MarkSeenAsync("me", new MarkAchievementsSeenRequest { Keys = ["x.y"] }, ctoken), 404);
    }

    [Fact]
    public async Task Get_WhenTheSettingsCannotBeRead_Is500()
    {
        // Arrange
        SettingsAre(RepositoryResult<UserAchievementSettings>.Error());

        // Act + Assert
        ShouldFailWith(await Build().GetAsync("me", TestContext.Current.CancellationToken), 500);
        ShouldFailWith(await Build().GetUnseenAsync("me", TestContext.Current.CancellationToken), 500);
    }

    [Fact]
    public async Task Get_WhenTheHikesCannotBeRead_Is500()
    {
        // Arrange
        _achievements.Setup(r => r.GetHikeFactsAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<IReadOnlyList<AchievementHikeFact>>.Error());

        // Act + Assert
        ShouldFailWith(await Build().GetAsync("me", TestContext.Current.CancellationToken), 500);
        ShouldFailWith(await Build().GetUnseenAsync("me", TestContext.Current.CancellationToken), 500);
    }

    [Fact]
    public async Task GetAndUnseen_CarryTheCountedKmOfEveryHike()
    {
        // Arrange
        _achievements.Setup(r => r.GetHikeFactsAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<IReadOnlyList<AchievementHikeFact>>.Success([Hike(1, 100.5m), Hike(2, 26.9m)]));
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

    private static AchievementHikeFact Hike(int id, decimal km)
    {
        return new AchievementHikeFact(id, km, null, null, DateOnly.FromDateTime(Now), Now);
    }

    [Fact]
    public async Task MarkSeen_WhenTheSaveFails_Is500()
    {
        // Arrange
        _achievements.Setup(r => r.MarkSeenAsync(UserId, It.IsAny<IReadOnlyCollection<string>>(), It.IsAny<DateTime>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult.Error());

        // Act + Assert
        ShouldFailWith(await Build().MarkSeenAsync("me", new MarkAchievementsSeenRequest { Keys = ["x.y"] }, TestContext.Current.CancellationToken), 500);
    }

    private sealed class FixedClock : TimeProvider
    {
        public override DateTimeOffset GetUtcNow()
        {
            return new DateTimeOffset(Now);
        }
    }
}
