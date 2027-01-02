// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data.Entities;
using Moq;
using WebDataContracts.RequestModels.Achievement;

namespace UnitTests.ServiceTests;

public class AchievementSettingsServiceTests
{
    private const int UserId = 7;

    private readonly Mock<IAchievementSettingsRepository> _settings = new();
    private readonly Mock<IUserAchievementRepository> _achievements = new();
    private readonly Mock<IHikeRepository> _hikes = new();
    private readonly Mock<IUserRepository> _users = new();

    public AchievementSettingsServiceTests()
    {
        _users.Setup(r => r.GetUserIdByIdentifierAsync("me", It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.Success(UserId));
        _settings.Setup(r => r.GetAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<UserAchievementSettings>.NotFound());
        _hikes.Setup(r => r.GetUncountedHikesAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync([]);
        _hikes.Setup(r => r.GetSavedMetricsAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync([]);
    }

    private AchievementSettingsService Build()
    {
        return new AchievementSettingsService(
            _settings.Object,
            _achievements.Object,
            _hikes.Object,
            _users.Object,
            new AchievementSettingsResponseFactory(),
            Microsoft.Extensions.Options.Options.Create(new HikeMetricsLimits()));
    }

    private static UpdateAchievementSettingsRequest Request(bool enabled)
    {
        return new UpdateAchievementSettingsRequest { Enabled = enabled };
    }

    [Fact]
    public async Task EveryAction_WhenTheUserIsUnknown_IsNotFound_WithoutTouchingTheSettings()
    {
        // Arrange
        _users.Setup(r => r.GetUserIdByIdentifierAsync("me", It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.NotFound());
        var service = Build();
        var ctoken = TestContext.Current.CancellationToken;

        // Act
        var get = await service.GetAsync("me", ctoken);
        var update = await service.UpdateAsync("me", Request(true), ctoken);
        var title = await service.ChooseTitleAsync("me", new ChooseAchievementTitleRequest { TitleKey = null }, ctoken);
        var show = await service.ShowTitleToFriendsAsync("me", new ShowAchievementTitleRequest { ShowTitleToFriends = true }, ctoken);
        var delete = await service.DeleteAllAsync("me", ctoken);

        // Assert
        ShouldFailWith(get, 404);
        ShouldFailWith(update, 404);
        ShouldFailWith(title, 404);
        ShouldFailWith(show, 404);
        ShouldFailWith(delete, 404);
        _settings.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task GetAsync_WithoutASettingsRow_IsOff()
    {
        // Act
        var result = await Build().GetAsync("me", TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        result.Value.Should().NotBeNull();
        result.Value.Enabled.Should().BeFalse();
    }

    [Fact]
    public async Task UpdateAsync_TurningOn_SavesTheBackfillOfTheUncountedHikes()
    {
        // Arrange
        var path = Utilities.GeoPath((12.94, 57.70), (12.94, 57.709));
        _hikes.Setup(r => r.GetUncountedHikesAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync([new UncountedHike(11, path, null, 5m, new DateTime(2026, 3, 2, 12, 0, 0, DateTimeKind.Utc))]);
        var saved = CaptureBackfill();

        // Act
        await Build().UpdateAsync("me", Request(true), TestContext.Current.CancellationToken);

        // Assert
        saved().Should().ContainSingle().Which.HikeId.Should().Be(11);
        _settings.Verify(r => r.UpdateAsync(UserId, true, It.IsAny<IReadOnlyCollection<HikeMetrics>>(), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task UpdateAsync_WhenAlreadyOn_ReadsNoHikesAndSavesNoBackfill()
    {
        // Arrange
        _settings.Setup(r => r.GetAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<UserAchievementSettings>.Success(new UserAchievementSettings { UserId = UserId, Enabled = true }));
        var saved = CaptureBackfill();

        // Act
        var result = await Build().UpdateAsync("me", Request(true), TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        saved().Should().BeEmpty();
        _settings.Verify(r => r.UpdateAsync(UserId, true, It.IsAny<IReadOnlyCollection<HikeMetrics>>(), It.IsAny<CancellationToken>()), Times.Once);
        _hikes.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task UpdateAsync_TurningOff_ReadsNoHikes()
    {
        // Act
        var result = await Build().UpdateAsync("me", Request(false), TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        _settings.Verify(r => r.UpdateAsync(UserId, false, It.IsAny<IReadOnlyCollection<HikeMetrics>>(), It.IsAny<CancellationToken>()), Times.Once);
        _hikes.VerifyNoOtherCalls();
    }

    private Func<IReadOnlyCollection<HikeMetrics>> CaptureBackfill()
    {
        IReadOnlyCollection<HikeMetrics>? saved = null;
        _settings.Setup(r => r.UpdateAsync(UserId, It.IsAny<bool>(), It.IsAny<IReadOnlyCollection<HikeMetrics>>(), It.IsAny<CancellationToken>()))
            .Callback<int, bool, IReadOnlyCollection<HikeMetrics>, CancellationToken>((_, _, backfill, _) => saved = backfill);

        return () => saved ?? throw new InvalidOperationException("expected the settings to be saved");
    }
}
