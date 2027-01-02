// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data.Entities;
using Moq;
using static UnitTests.TestData.HikeFacts;

namespace UnitTests.ServiceTests;

public class AchievementServiceTests
{
    private const int UserId = 7;
    private static readonly DateTime Now = new(2026, 12, 5, 18, 0, 0, DateTimeKind.Utc);

    private readonly Mock<IAchievementSettingsRepository> _settings = new();
    private readonly Mock<IUserAchievementRepository> _achievements = new();
    private readonly Mock<IDomainEventRepository> _events = new();
    private IReadOnlyCollection<UserAchievement> _saved = [];
    private string? _firstTitle;

    public AchievementServiceTests()
    {
        _settings.Setup(r => r.GetAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<UserAchievementSettings>.Success(new UserAchievementSettings { UserId = UserId, Enabled = true }));
        _achievements.Setup(r => r.GetFactsAsync(UserId, It.IsAny<int[]>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(Hiked(Hike(3m), Hike(3m)));
        _achievements.Setup(r => r.GetUnlockedAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync([Unlocked("distance.total.1")]);
        _achievements.Setup(r => r.AddUnlockedAsync(UserId, It.IsAny<IReadOnlyCollection<UserAchievement>>(), It.IsAny<string?>(), It.IsAny<CancellationToken>()))
            .Callback((int _, IReadOnlyCollection<UserAchievement> unlocked, string? firstTitle, CancellationToken _) =>
            {
                _saved = unlocked;
                _firstTitle = firstTitle;
            });
    }

    private AchievementService Build()
    {
        return new AchievementService(_settings.Object, _achievements.Object, _events.Object, new FixedClock(Now));
    }

    private static UserAchievement Unlocked(string key)
    {
        return new UserAchievement { UserId = UserId, Key = key, UnlockedAt = Now.AddDays(-1) };
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Evaluate_SavesTheBadgesNewlyReached_AsBackdatedOrNot(bool backdated)
    {
        await Build().EvaluateAsync(UserId, backdated, TestContext.Current.CancellationToken);

        _saved.Select(a => a.Key).Should().BeEquivalentTo(
            ["distance.total.5", "distance.longest.1", "distance.longest.2", "distance.longest.3", "hikes.count.1"]);
        _saved.Should().AllSatisfy(badge =>
        {
            badge.UnlockedAt.Should().Be(Now);
            badge.KmTotalAtUnlock.Should().Be(6m);
            badge.Backdated.Should().Be(backdated);
        });
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task TheFirstBadgesWithATitle_GiveTheUserTheirFirstTitle_AlsoInARecount(bool recount)
    {
        _achievements.Setup(r => r.GetUnlockedAsync(UserId, It.IsAny<CancellationToken>())).ReturnsAsync([]);

        var ctoken = TestContext.Current.CancellationToken;
        await (recount ? Build().RecountAsync(UserId, ctoken) : Build().EvaluateAsync(UserId, backdated: false, ctoken));

        _firstTitle.Should().Be("distance.total.1");
    }

    [Fact]
    public async Task Recount_SavesTheBadgesNewlyReached_AsBackdated()
    {
        await Build().RecountAsync(UserId, TestContext.Current.CancellationToken);

        _saved.Should().HaveCount(5).And.OnlyContain(badge => badge.Backdated);
    }

    [Fact]
    public async Task Recount_LeavesAWalkSavedWhileItReadsTheHikes_ToThatWalk()
    {
        // Arrange
        _achievements.Setup(r => r.GetFactsAsync(UserId, It.IsAny<int[]>(), It.IsAny<CancellationToken>()))
            .Callback(() => _events.Setup(r => r.HasUnsettledAsync("user:7", It.IsAny<CancellationToken>())).ReturnsAsync(true))
            .ReturnsAsync(Hiked(Hike(3m), Hike(3m)));

        // Act
        await Build().RecountAsync(UserId, TestContext.Current.CancellationToken);

        // Assert
        _saved.Should().BeEmpty();
    }

    [Fact]
    public async Task Evaluate_WhenOff_ReadsAndSavesNothing()
    {
        _settings.Setup(r => r.GetAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<UserAchievementSettings>.Success(new UserAchievementSettings { UserId = UserId, Enabled = false }));

        await Build().EvaluateAsync(UserId, backdated: false, TestContext.Current.CancellationToken);

        _achievements.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task Evaluate_WhenNeverTurnedOn_ReadsAndSavesNothing()
    {
        _settings.Setup(r => r.GetAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<UserAchievementSettings>.NotFound());

        await Build().EvaluateAsync(UserId, backdated: false, TestContext.Current.CancellationToken);

        _achievements.VerifyNoOtherCalls();
    }
}
