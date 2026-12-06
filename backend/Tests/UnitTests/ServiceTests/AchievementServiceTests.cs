// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data.Entities;
using Moq;

namespace UnitTests.ServiceTests;

public class AchievementServiceTests
{
    private const int UserId = 7;
    private static readonly DateTime Now = new(2026, 12, 5, 18, 0, 0, DateTimeKind.Utc);

    private readonly Mock<IAchievementSettingsRepository> _settings = new();
    private readonly Mock<IUserAchievementRepository> _achievements = new();
    private IReadOnlyCollection<UserAchievement> _saved = [];

    public AchievementServiceTests()
    {
        _settings.Setup(r => r.GetAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<UserAchievementSettings>.Success(new UserAchievementSettings { UserId = UserId, Enabled = true }));
        _achievements.Setup(r => r.GetHikeFactsAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<IReadOnlyList<AchievementHikeFact>>.Success([Hike(3m), Hike(3m)]));
        _achievements.Setup(r => r.GetUnlockedAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<IReadOnlyList<UserAchievement>>.Success([Unlocked("distance.total.1")]));
        _achievements.Setup(r => r.AddUnlockedAsync(UserId, It.IsAny<IReadOnlyCollection<UserAchievement>>(), It.IsAny<CancellationToken>()))
            .Callback((int _, IReadOnlyCollection<UserAchievement> unlocked, CancellationToken _) => _saved = unlocked)
            .ReturnsAsync(RepositoryResult.Success());
    }

    private AchievementService Build()
    {
        return new AchievementService(_settings.Object, _achievements.Object, new FixedClock());
    }

    private static AchievementHikeFact Hike(decimal km)
    {
        return new AchievementHikeFact(1, km, null, null, DateOnly.FromDateTime(Now), Now);
    }

    private static UserAchievement Unlocked(string key)
    {
        return new UserAchievement { UserId = UserId, Key = key, UnlockedAt = Now.AddDays(-1) };
    }

    private static void ShouldFailWith(Result result, int statusCode)
    {
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(statusCode);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task Evaluate_SavesTheBadgesNewlyReached_AsBackdatedOrNot(bool backdated)
    {
        var result = await Build().EvaluateAsync(UserId, backdated, TestContext.Current.CancellationToken);

        result.Success.Should().BeTrue();
        _saved.Select(a => a.Key).Should().BeEquivalentTo(
            ["distance.total.5", "distance.longest.1", "distance.longest.2", "distance.longest.3", "hikes.count.1"]);
        _saved.Should().AllSatisfy(badge =>
        {
            badge.UnlockedAt.Should().Be(Now);
            badge.KmTotalAtUnlock.Should().Be(6m);
            badge.Backdated.Should().Be(backdated);
        });
    }

    [Fact]
    public async Task Evaluate_WhenOff_ReadsAndSavesNothing()
    {
        _settings.Setup(r => r.GetAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<UserAchievementSettings>.Success(new UserAchievementSettings { UserId = UserId, Enabled = false }));

        var result = await Build().EvaluateAsync(UserId, backdated: false, TestContext.Current.CancellationToken);

        result.Success.Should().BeTrue();
        _achievements.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task Evaluate_WhenNeverTurnedOn_ReadsAndSavesNothing()
    {
        _settings.Setup(r => r.GetAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<UserAchievementSettings>.NotFound());

        var result = await Build().EvaluateAsync(UserId, backdated: false, TestContext.Current.CancellationToken);

        result.Success.Should().BeTrue();
        _achievements.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task Evaluate_WhenTheSettingsCannotBeRead_FailsSoTheEventRetries()
    {
        _settings.Setup(r => r.GetAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<UserAchievementSettings>.Error());

        ShouldFailWith(await Build().EvaluateAsync(UserId, backdated: false, TestContext.Current.CancellationToken), 500);
        _achievements.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task Evaluate_WhenTheHikesCannotBeRead_FailsAndSavesNothing()
    {
        _achievements.Setup(r => r.GetHikeFactsAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<IReadOnlyList<AchievementHikeFact>>.Error());

        ShouldFailWith(await Build().EvaluateAsync(UserId, backdated: false, TestContext.Current.CancellationToken), 500);
        _achievements.Verify(r => r.AddUnlockedAsync(It.IsAny<int>(), It.IsAny<IReadOnlyCollection<UserAchievement>>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task Evaluate_WhenTheUnlockedCannotBeRead_FailsAndSavesNothing()
    {
        _achievements.Setup(r => r.GetUnlockedAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<IReadOnlyList<UserAchievement>>.Error());

        ShouldFailWith(await Build().EvaluateAsync(UserId, backdated: false, TestContext.Current.CancellationToken), 500);
        _achievements.Verify(r => r.AddUnlockedAsync(It.IsAny<int>(), It.IsAny<IReadOnlyCollection<UserAchievement>>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task Evaluate_WhenTheSaveFails_FailsSoTheEventRetries()
    {
        _achievements.Setup(r => r.AddUnlockedAsync(UserId, It.IsAny<IReadOnlyCollection<UserAchievement>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult.Error());

        ShouldFailWith(await Build().EvaluateAsync(UserId, backdated: false, TestContext.Current.CancellationToken), 500);
    }

    private sealed class FixedClock : TimeProvider
    {
        public override DateTimeOffset GetUtcNow()
        {
            return new DateTimeOffset(Now);
        }
    }
}
