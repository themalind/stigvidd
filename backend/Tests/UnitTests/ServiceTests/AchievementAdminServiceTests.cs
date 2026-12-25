// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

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
        _users.Setup(r => r.GetUserIdByIdentifierAsync("user", It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.Success(UserId));
        _settings.Setup(r => r.GetAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<UserAchievementSettings>.Success(new UserAchievementSettings { UserId = UserId, Enabled = true }));
        _achievements.Setup(r => r.GetUnlockedAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync([new UserAchievement { UserId = UserId, Key = "distance.total.1", KmTotalAtUnlock = 1.2m }]);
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
    public async Task GetAndRecalculate_WhenTheUserIsUnknown_AreNotFound()
    {
        _users.Setup(r => r.GetUserIdByIdentifierAsync("user", It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.NotFound());

        ShouldFailWith(await Build().GetAsync("user", TestContext.Current.CancellationToken), 404);
        ShouldFailWith(await Build().RecalculateAsync("user", TestContext.Current.CancellationToken), 404);
        _service.VerifyNoOtherCalls();
    }
}
