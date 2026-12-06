// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Core.Services.Hikes;
using Core.Spatial;
using Core.TrailImport.Matching;
using Infrastructure.Data.Entities;
using Microsoft.Extensions.Options;
using Moq;
using NetTopologySuite.Geometries;
using UnitTests.TestData;
using WebDataContracts.ResponseModels.Achievement;

namespace UnitTests.ServiceTests;

public class TrailProgressServiceTests
{
    private const int UserId = 7;
    private const int HikeId = 40;
    private const int TrailId = 3;
    private const string HikeIdentifier = "hike-1";
    private const string TrailIdentifier = "trail-1";

    private static readonly LineString Trail = TrailWalks.ToarpDalsjonRunt();
    private static readonly TrailProgressLimits Limits = new();
    private static readonly string TrailFingerprint = GeometryFingerprint.Compute(Trail);

    private readonly Mock<ITrailProgressRepository> _progress = new();
    private readonly Mock<IAchievementSettingsRepository> _settings = new();
    private readonly Mock<IUserRepository> _users = new();
    private readonly List<TrailLapUpdate> _saved = [];

    public TrailProgressServiceTests()
    {
        _settings.Setup(r => r.GetAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<UserAchievementSettings>.Success(new UserAchievementSettings { UserId = UserId, Enabled = true }));
        _progress.Setup(r => r.GetTrailAsync(TrailIdentifier, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<ProgressTrail>.Success(new ProgressTrail(TrailId, Trail, 4.3m, 2)));
        Lap(new TrailLap(null, 0m, null, null, false, 0));
        _progress.Setup(r => r.SaveLapAsync(It.IsAny<TrailLapUpdate>(), It.IsAny<CancellationToken>()))
            .Callback<TrailLapUpdate, CancellationToken>((update, _) => _saved.Add(update))
            .ReturnsAsync(RepositoryResult.Success());
    }

    private TrailProgressService Build()
    {
        return new TrailProgressService(
            _progress.Object,
            _settings.Object,
            _users.Object,
            new TrailProgressResponseFactory(),
            new FixedClock(),
            Options.Create(Limits),
            Options.Create(new HikeMetricsLimits()));
    }

    private void Hike(LineString path, decimal countedKm = 4.3m, int userId = UserId)
    {
        _progress.Setup(r => r.GetHikeAsync(HikeIdentifier, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<ProgressHike>.Success(new ProgressHike(HikeId, userId, path, TrailWalks.WalkingTimes(path), countedKm)));
    }

    private void Lap(TrailLap lap)
    {
        _progress.Setup(r => r.GetLapAsync(UserId, TrailId, HikeId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailLap>.Success(lap));
    }

    private Task<Result> RecordAsync(string? trailIdentifier = TrailIdentifier)
    {
        return Build().RecordAsync(new HikeSaved(HikeIdentifier, UserId, trailIdentifier), TestContext.Current.CancellationToken);
    }

    private static MultiLineString FirstHalfCovered()
    {
        var firstHalf = TrailWalks.Walk(Trail, 0, 0.5);
        return new TrailCoverage(Trail, Limits).WalkedNear(firstHalf, WalkedDistance.CountedSteps(firstHalf, TrailWalks.WalkingTimes(firstHalf), new HikeMetricsLimits()));
    }

    private Task<Result<TrailProgressResponse>> GetAsync(TrailLap lap)
    {
        _users.Setup(r => r.GetUserIdByIdentifierAsync("user-1", It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.Success(UserId));
        _progress.Setup(r => r.GetLapAsync(UserId, TrailId, null, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<TrailLap>.Success(lap));
        return Build().GetAsync("user-1", TrailIdentifier, TestContext.Current.CancellationToken);
    }

    [Fact]
    public async Task AWholeLapInOneHike_CompletesTheTrail_AsASingleHike_AndStartsTheNextLapEmpty()
    {
        // Arrange
        Hike(TrailWalks.Walk(Trail, 0, 1));

        // Act
        var result = await RecordAsync();

        // Assert
        result.Success.Should().BeTrue();
        var update = _saved.Should().ContainSingle().Which;
        ((object?)update.Covered).Should().BeNull();
        update.CoveragePercent.Should().Be(0m);
        update.Completed.Should().NotBeNull();
        update.Completed.SingleHike.Should().BeTrue();
        update.Completed.Coverage.Should().BeGreaterThanOrEqualTo(Limits.CompletePercent);
        update.Completed.HikeId.Should().Be(HikeId);
        update.Completed.TrailLengthKm.Should().Be(4.3m);
        update.Completed.Classification.Should().Be(2);
        update.Completed.CompletedAt.Should().Be(FixedClock.Now.UtcDateTime);
    }

    [Fact]
    public async Task HalfALap_IsKeptAsProgress()
    {
        // Arrange
        Hike(TrailWalks.Walk(Trail, 0, 0.5));

        // Act
        await RecordAsync();

        // Assert
        var update = _saved.Should().ContainSingle().Which;
        update.Completed.Should().BeNull();
        ((object?)update.Covered).Should().NotBeNull();
        update.CoveragePercent.Should().BeInRange(45m, 55m);
        update.ExpectedVersion.Should().BeNull();
    }

    [Fact]
    public async Task TheSecondHalfOnTopOfTheFirst_CompletesTheTrail_NotAsASingleHike()
    {
        // Arrange
        var covered = FirstHalfCovered();
        Lap(new TrailLap(covered, new TrailCoverage(Trail, Limits).Percent(covered), TrailFingerprint, 4, false, 0));
        Hike(TrailWalks.Walk(Trail, 0.5, 1, seed: 2));

        // Act
        await RecordAsync();

        // Assert
        var update = _saved.Should().ContainSingle().Which;
        update.Completed.Should().NotBeNull();
        update.Completed.SingleHike.Should().BeFalse();
        update.ExpectedVersion.Should().Be(4);
    }

    [Fact]
    public async Task AHikeAlreadyInTheProgress_IsNotAddedAgain()
    {
        // Arrange
        Hike(TrailWalks.Walk(Trail, 0, 1));
        Lap(new TrailLap(null, 0m, TrailFingerprint, 2, true, 1));

        // Act
        var result = await RecordAsync();

        // Assert
        result.Success.Should().BeTrue();
        _saved.Should().BeEmpty();
    }

    [Fact]
    public async Task ADuplicateHike_ThatCountsNoKm_AddsNothing()
    {
        // Arrange
        Hike(TrailWalks.Walk(Trail, 0, 1), countedKm: 0m);

        // Act
        await RecordAsync();

        // Assert
        _saved.Should().BeEmpty();
    }

    [Fact]
    public async Task AHikeOffTheTrail_AddsNothing()
    {
        // Arrange
        var lap = TrailWalks.Walk(Trail, 0, 1);
        Hike(GeoPointFactory.FromLonLatPath(lap.Coordinates.Select(c => new Coordinate(c.X, c.Y + 0.05))));

        // Act
        await RecordAsync();

        // Assert
        _saved.Should().BeEmpty();
    }

    [Fact]
    public async Task SomeoneElsesHike_AddsNothing()
    {
        // Arrange
        Hike(TrailWalks.Walk(Trail, 0, 1), userId: UserId + 1);

        // Act
        await RecordAsync();

        // Assert
        _saved.Should().BeEmpty();
    }

    [Fact]
    public async Task AHikeWithoutATrail_ReadsNothing()
    {
        // Act
        var result = await RecordAsync(trailIdentifier: null);

        // Assert
        result.Success.Should().BeTrue();
        _progress.VerifyNoOtherCalls();
        _settings.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task WithAchievementsOff_NothingIsRecorded()
    {
        // Arrange
        _settings.Setup(r => r.GetAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<UserAchievementSettings>.Success(new UserAchievementSettings { UserId = UserId, Enabled = false }));
        Hike(TrailWalks.Walk(Trail, 0, 1));

        // Act
        var result = await RecordAsync();

        // Assert
        result.Success.Should().BeTrue();
        _saved.Should().BeEmpty();
    }

    [Fact]
    public async Task ADeletedTrail_AddsNothing()
    {
        // Arrange
        Hike(TrailWalks.Walk(Trail, 0, 1));
        _progress.Setup(r => r.GetTrailAsync(TrailIdentifier, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<ProgressTrail>.NotFound());

        // Act
        var result = await RecordAsync();

        // Assert
        result.Success.Should().BeTrue();
        _saved.Should().BeEmpty();
    }

    [Fact]
    public async Task ALostRace_ReadsTheLapAgain_AndSavesOnTopOfTheWinner()
    {
        // Arrange
        Hike(TrailWalks.Walk(Trail, 0, 0.5));
        _progress.SetupSequence(r => r.SaveLapAsync(It.IsAny<TrailLapUpdate>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult.Conflict())
            .ReturnsAsync(RepositoryResult.Success());

        // Act
        var result = await RecordAsync();

        // Assert
        result.Success.Should().BeTrue();
        _progress.Verify(r => r.GetLapAsync(UserId, TrailId, HikeId, It.IsAny<CancellationToken>()), Times.Exactly(2));
        _progress.Verify(r => r.SaveLapAsync(It.IsAny<TrailLapUpdate>(), It.IsAny<CancellationToken>()), Times.Exactly(2));
    }

    [Fact]
    public async Task ARaceLostEveryTime_FailsSoTheEventRetries()
    {
        // Arrange
        Hike(TrailWalks.Walk(Trail, 0, 0.5));
        _progress.Setup(r => r.SaveLapAsync(It.IsAny<TrailLapUpdate>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult.Conflict());

        // Act
        var result = await RecordAsync();

        // Assert
        result.Success.Should().BeFalse();
    }

    [Fact]
    public async Task UnreadableSettings_FailSoTheEventRetries()
    {
        // Arrange
        _settings.Setup(r => r.GetAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<UserAchievementSettings>.Error());

        // Act
        var result = await RecordAsync();

        // Assert
        result.Success.Should().BeFalse();
    }

    [Fact]
    public async Task Get_WithAchievementsOff_IsEmpty()
    {
        // Arrange
        _users.Setup(r => r.GetUserIdByIdentifierAsync("user-1", It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.Success(UserId));
        _settings.Setup(r => r.GetAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<UserAchievementSettings>.NotFound());

        // Act
        var result = await Build().GetAsync("user-1", TrailIdentifier, TestContext.Current.CancellationToken);

        // Assert
        result.Value.Should().NotBeNull();
        result.Value.CoveragePercent.Should().Be(0m);
        result.Value.TimesCompleted.Should().Be(0);
        result.Value.CoveredParts.Should().BeEmpty();
        _progress.Verify(r => r.GetLapAsync(It.IsAny<int>(), It.IsAny<int>(), It.IsAny<int?>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task Get_WhileTheTrailIsUnchanged_ReturnsTheStoredPercent()
    {
        // Act
        var result = await GetAsync(new TrailLap(FirstHalfCovered(), 42.5m, TrailFingerprint, 3, false, 1));

        // Assert
        result.Value.Should().NotBeNull();
        result.Value.CoveragePercent.Should().Be(42.5m);
        result.Value.TimesCompleted.Should().Be(1);
        result.Value.CoveredParts.Should().NotBeEmpty();
    }

    [Fact]
    public async Task Get_AfterTheTrailWasRedrawn_MeasuresThePercentAgain()
    {
        // Act
        var result = await GetAsync(new TrailLap(FirstHalfCovered(), 42.5m, "an older line", 3, false, 0));

        // Assert
        result.Value.Should().NotBeNull();
        result.Value.CoveragePercent.Should().BeInRange(45m, 55m);
    }

    [Fact]
    public async Task ARedrawnTrail_MeasuresWhatWasCoveredBefore_SoHalfALapIsNotASingleHike()
    {
        // Arrange: the stored percent says nothing was covered, but it was measured on an older line
        Lap(new TrailLap(FirstHalfCovered(), 0m, "an older line", 4, false, 0));
        Hike(TrailWalks.Walk(Trail, 0.5, 1, seed: 2));

        // Act
        await RecordAsync();

        // Assert
        var update = _saved.Should().ContainSingle().Which;
        update.Completed.Should().NotBeNull();
        update.Completed.SingleHike.Should().BeFalse();
        update.TrailFingerprint.Should().Be(TrailFingerprint);
    }

    [Fact]
    public async Task Get_OfAnUnknownTrail_Is404()
    {
        // Arrange
        _users.Setup(r => r.GetUserIdByIdentifierAsync("user-1", It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<int>.Success(UserId));
        _progress.Setup(r => r.GetTrailAsync("nope", It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<ProgressTrail>.NotFound());

        // Act
        var result = await Build().GetAsync("user-1", "nope", TestContext.Current.CancellationToken);

        // Assert
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(404);
    }

    private sealed class FixedClock : TimeProvider
    {
        public static readonly DateTimeOffset Now = new(2026, 6, 20, 9, 0, 0, TimeSpan.Zero);

        public override DateTimeOffset GetUtcNow()
        {
            return Now;
        }
    }
}
