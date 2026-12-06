// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using System.Linq.Expressions;
using AwesomeAssertions;
using Infrastructure.Data.Entities;
using Moq;

namespace UnitTests.ServiceTests;

public class AchievementAdminServiceTests
{
    private const int UserId = 7;

    private readonly Mock<IUserRepository> _users = new();
    private readonly Mock<IAchievementSettingsRepository> _settings = new();
    private readonly Mock<IUserAchievementRepository> _achievements = new();
    private readonly Mock<IAchievementService> _service = new();

    public AchievementAdminServiceTests()
    {
        _users.Setup(r => r.GetUserByIdentifierAsync("user", It.IsAny<Expression<Func<User, int>>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.Success(UserId));
        _settings.Setup(r => r.GetAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<UserAchievementSettings>.Success(new UserAchievementSettings { UserId = UserId, Enabled = true }));
        _achievements.Setup(r => r.GetUnlockedAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<IReadOnlyList<UserAchievement>>.Success(
                [new UserAchievement { UserId = UserId, Key = "distance.total.1", KmTotalAtUnlock = 1.2m }]));
        _service.Setup(s => s.EvaluateAsync(UserId, It.IsAny<bool>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(Result.Ok());
    }

    private AchievementAdminService Build()
    {
        return new AchievementAdminService(_users.Object, _settings.Object, _achievements.Object, _service.Object, new AdminUserAchievementsResponseFactory());
    }

    private static void ShouldFailWith(Result result, int statusCode)
    {
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(statusCode);
    }

    [Fact]
    public async Task Get_ShowsTheSettingAndTheBadges()
    {
        var result = await Build().GetAsync("user", TestContext.Current.CancellationToken);

        result.Success.Should().BeTrue();
        result.Value.Should().NotBeNull();
        result.Value.Enabled.Should().BeTrue();
        result.Value.Achievements.Select(a => a.Key).Should().Equal("distance.total.1");
        _service.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task Recalculate_RunsTheEvaluationAsBackdated_ThenShowsTheResult()
    {
        var result = await Build().RecalculateAsync("user", TestContext.Current.CancellationToken);

        result.Success.Should().BeTrue();
        _service.Verify(s => s.EvaluateAsync(UserId, true, It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task Recalculate_WhenTheEvaluationFails_IsAServerError()
    {
        _service.Setup(s => s.EvaluateAsync(UserId, true, It.IsAny<CancellationToken>()))
            .ReturnsAsync(Result.Fail(new Message(500, "boom")));

        ShouldFailWith(await Build().RecalculateAsync("user", TestContext.Current.CancellationToken), 500);
    }

    [Theory]
    [InlineData(RepositoryResultStatus.NotFound, 404)]
    [InlineData(RepositoryResultStatus.Error, 500)]
    public async Task GetAndRecalculate_WhenTheUserLookupFails_SayWhy(RepositoryResultStatus status, int statusCode)
    {
        _users.Setup(r => r.GetUserByIdentifierAsync("user", It.IsAny<Expression<Func<User, int>>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(status == RepositoryResultStatus.Error ? RepositoryResult<int>.Error() : RepositoryResult<int>.NotFound());

        ShouldFailWith(await Build().GetAsync("user", TestContext.Current.CancellationToken), statusCode);
        ShouldFailWith(await Build().RecalculateAsync("user", TestContext.Current.CancellationToken), statusCode);
        _service.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task Get_WhenTheBadgesCannotBeRead_IsAServerError()
    {
        _achievements.Setup(r => r.GetUnlockedAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<IReadOnlyList<UserAchievement>>.Error());

        ShouldFailWith(await Build().GetAsync("user", TestContext.Current.CancellationToken), 500);
    }

    [Fact]
    public async Task Get_WhenTheSettingsCannotBeRead_IsAServerError()
    {
        _settings.Setup(r => r.GetAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<UserAchievementSettings>.Error());

        ShouldFailWith(await Build().GetAsync("user", TestContext.Current.CancellationToken), 500);
    }
}
