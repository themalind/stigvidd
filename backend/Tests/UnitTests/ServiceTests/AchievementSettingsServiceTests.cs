// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using System.Linq.Expressions;
using AwesomeAssertions;
using Infrastructure.Data.Entities;
using Moq;
using WebDataContracts.RequestModels.Achievement;

namespace UnitTests.ServiceTests;

public class AchievementSettingsServiceTests
{
    private const int UserId = 7;

    private readonly Mock<IAchievementSettingsRepository> _settings = new();
    private readonly Mock<IHikeRepository> _hikes = new();
    private readonly Mock<IUserRepository> _users = new();

    public AchievementSettingsServiceTests()
    {
        _users.Setup(r => r.GetUserByIdentifierAsync("me", It.IsAny<Expression<Func<User, int>>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.Success(UserId));
        _settings.Setup(r => r.GetAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<UserAchievementSettings>.NotFound());
        _settings.Setup(r => r.UpdateAsync(UserId, It.IsAny<bool>(), It.IsAny<bool?>(), It.IsAny<IReadOnlyCollection<HikeMetrics>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult.Success());
        _settings.Setup(r => r.DeleteAllAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult.Success());
        _hikes.Setup(r => r.GetUncountedHikesAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<IReadOnlyList<UncountedHike>>.Success([]));
        _hikes.Setup(r => r.GetSavedMetricsAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<IReadOnlyList<SavedHikeMetrics>>.Success([]));
    }

    private AchievementSettingsService Build()
    {
        return new AchievementSettingsService(
            _settings.Object,
            _hikes.Object,
            _users.Object,
            new AchievementSettingsResponseFactory(),
            Microsoft.Extensions.Options.Options.Create(new HikeMetricsLimits()));
    }

    private static UpdateAchievementSettingsRequest Request(bool enabled)
    {
        return new UpdateAchievementSettingsRequest { Enabled = enabled };
    }

    private static void ShouldFailWith(Result result, int statusCode)
    {
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(statusCode);
    }

    [Theory]
    [InlineData(RepositoryResultStatus.NotFound, 404)]
    [InlineData(RepositoryResultStatus.Error, 500)]
    public async Task EveryAction_WhenTheUserCannotBeRead_FailsWithoutTouchingTheSettings(RepositoryResultStatus status, int expected)
    {
        // Arrange
        _users.Setup(r => r.GetUserByIdentifierAsync("me", It.IsAny<Expression<Func<User, int>>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(status == RepositoryResultStatus.Error ? RepositoryResult<int>.Error() : RepositoryResult<int>.NotFound());
        var service = Build();
        var ctoken = TestContext.Current.CancellationToken;

        // Act
        var get = await service.GetAsync("me", ctoken);
        var update = await service.UpdateAsync("me", Request(true), ctoken);
        var delete = await service.DeleteAllAsync("me", ctoken);

        // Assert
        ShouldFailWith(get, expected);
        ShouldFailWith(update, expected);
        ShouldFailWith(delete, expected);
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
    public async Task GetAsync_WhenTheSettingsCannotBeRead_Is500()
    {
        // Arrange
        _settings.Setup(r => r.GetAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<UserAchievementSettings>.Error());

        // Act
        var result = await Build().GetAsync("me", TestContext.Current.CancellationToken);

        // Assert
        ShouldFailWith(result, 500);
    }

    [Fact]
    public async Task UpdateAsync_TurningOn_SavesTheBackfillOfTheUncountedHikes()
    {
        // Arrange
        var path = Utilities.GeoPath((12.94, 57.70), (12.94, 57.709));
        _hikes.Setup(r => r.GetUncountedHikesAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<IReadOnlyList<UncountedHike>>.Success(
                [new UncountedHike(11, path, null, 5m, new DateTime(2026, 3, 2, 12, 0, 0, DateTimeKind.Utc))]));
        var saved = CaptureBackfill();

        // Act
        await Build().UpdateAsync("me", Request(true), TestContext.Current.CancellationToken);

        // Assert
        saved().Should().ContainSingle().Which.HikeId.Should().Be(11);
        _settings.Verify(r => r.UpdateAsync(UserId, true, null, It.IsAny<IReadOnlyCollection<HikeMetrics>>(), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task UpdateAsync_WhenAlreadyOn_ReadsNoHikesAndSavesNoBackfill()
    {
        // Arrange
        _settings.Setup(r => r.GetAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<UserAchievementSettings>.Success(new UserAchievementSettings { UserId = UserId, Enabled = true }));
        var saved = CaptureBackfill();

        // Act
        var result = await Build().UpdateAsync(
            "me", new UpdateAchievementSettingsRequest { Enabled = true, ShowSecret = true }, TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        saved().Should().BeEmpty();
        _settings.Verify(r => r.UpdateAsync(UserId, true, true, It.IsAny<IReadOnlyCollection<HikeMetrics>>(), It.IsAny<CancellationToken>()), Times.Once);
        _hikes.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task UpdateAsync_TurningOff_ReadsNoHikes()
    {
        // Act
        var result = await Build().UpdateAsync("me", Request(false), TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        _settings.Verify(r => r.UpdateAsync(UserId, false, null, It.IsAny<IReadOnlyCollection<HikeMetrics>>(), It.IsAny<CancellationToken>()), Times.Once);
        _hikes.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task UpdateAsync_WhenTheSettingsCannotBeRead_Is500AndSavesNothing()
    {
        // Arrange
        _settings.Setup(r => r.GetAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<UserAchievementSettings>.Error());

        // Act
        var result = await Build().UpdateAsync("me", Request(true), TestContext.Current.CancellationToken);

        // Assert
        ShouldFailWith(result, 500);
        VerifyNothingSaved();
    }

    private Func<IReadOnlyCollection<HikeMetrics>> CaptureBackfill()
    {
        IReadOnlyCollection<HikeMetrics>? saved = null;
        _settings.Setup(r => r.UpdateAsync(UserId, It.IsAny<bool>(), It.IsAny<bool?>(), It.IsAny<IReadOnlyCollection<HikeMetrics>>(), It.IsAny<CancellationToken>()))
            .Callback<int, bool, bool?, IReadOnlyCollection<HikeMetrics>, CancellationToken>((_, _, _, backfill, _) => saved = backfill)
            .ReturnsAsync(RepositoryResult.Success());

        return () => saved ?? throw new InvalidOperationException("expected the settings to be saved");
    }

    private void VerifyNothingSaved()
    {
        _settings.Verify(
            r => r.UpdateAsync(It.IsAny<int>(), It.IsAny<bool>(), It.IsAny<bool?>(), It.IsAny<IReadOnlyCollection<HikeMetrics>>(), It.IsAny<CancellationToken>()),
            Times.Never);
    }

    [Fact]
    public async Task UpdateAsync_TurningOn_WhenTheHikesCannotBeRead_Is500AndTurnsNothingOn()
    {
        // Arrange
        _hikes.Setup(r => r.GetUncountedHikesAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<IReadOnlyList<UncountedHike>>.Error());

        // Act
        var result = await Build().UpdateAsync("me", Request(true), TestContext.Current.CancellationToken);

        // Assert
        ShouldFailWith(result, 500);
        VerifyNothingSaved();
    }

    [Fact]
    public async Task UpdateAsync_WhenTheSaveFails_Is500()
    {
        // Arrange
        _settings.Setup(r => r.UpdateAsync(UserId, It.IsAny<bool>(), It.IsAny<bool?>(), It.IsAny<IReadOnlyCollection<HikeMetrics>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult.Error());

        // Act
        var result = await Build().UpdateAsync("me", Request(false), TestContext.Current.CancellationToken);

        // Assert
        ShouldFailWith(result, 500);
    }

    [Fact]
    public async Task DeleteAllAsync_WhenTheDeleteFails_Is500()
    {
        // Arrange
        _settings.Setup(r => r.DeleteAllAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult.Error());

        // Act
        var result = await Build().DeleteAllAsync("me", TestContext.Current.CancellationToken);

        // Assert
        ShouldFailWith(result, 500);
    }
}
