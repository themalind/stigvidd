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
    private const int OtherTrailId = 4;
    private const string HikeIdentifier = "hike-1";
    private const string TrailIdentifier = "trail-1";

    private static readonly DateTime Now = new(2026, 6, 20, 9, 0, 0, DateTimeKind.Utc);
    private static readonly DateOnly WalkedOn = new(2026, 6, 19);
    private static readonly LineString Trail = TrailWalks.ToarpDalsjonRunt();
    private static readonly TrailProgressLimits Limits = new();
    private static readonly string TrailFingerprint = GeometryFingerprint.Compute(Trail);

    private readonly Mock<ITrailProgressRepository> _progress = new();
    private readonly Mock<IAchievementSettingsRepository> _settings = new();
    private readonly Mock<IUserRepository> _users = new();
    private readonly RecordingLogger<TrailProgressService> _logger = new();
    private readonly List<TrailLapUpdate> _saved = [];

    public TrailProgressServiceTests()
    {
        _settings.Setup(r => r.GetAsync(UserId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<UserAchievementSettings>.Success(new UserAchievementSettings { UserId = UserId, Enabled = true }));
        _progress.Setup(r => r.GetTrailAsync(TrailIdentifier, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<ProgressTrail>.Success(new ProgressTrail(TrailId, Trail, 4.3m, 2)));
        Lap(new TrailLap(null, 0m, null, null, false, 0));
        Near();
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
            new FixedClock(Now),
            Options.Create(Limits),
            Options.Create(new HikeMetricsLimits()),
            _logger);
    }

    private void Hike(LineString path, decimal countedKm = 4.3m, int userId = UserId)
    {
        _progress.Setup(r => r.GetHikeAsync(HikeIdentifier, It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<ProgressHike>.Success(new ProgressHike(HikeId, userId, path, TrailWalks.WalkingTimes(path), countedKm, WalkedOn)));
    }

    private void Lap(TrailLap lap)
    {
        _progress.Setup(r => r.GetLapAsync(UserId, TrailId, HikeId, It.IsAny<CancellationToken>()))
            .ReturnsAsync(lap);
    }

    // keep-comment: the chosen trail is near its own walk too
    private void Near(params ProgressTrail[] others)
    {
        _progress.Setup(r => r.GetTrailsNearAsync(It.IsAny<LineString>(), Limits.ToleranceMetres, It.IsAny<CancellationToken>()))
            .ReturnsAsync([new ProgressTrail(TrailId, Trail, 4.3m, 2), .. others]);
        foreach (var other in others)
        {
            _progress.Setup(r => r.GetLapAsync(UserId, other.Id, HikeId, It.IsAny<CancellationToken>()))
                .ReturnsAsync(new TrailLap(null, 0m, null, null, false, 0));
        }
    }

    private static ProgressTrail Other(LineString line)
    {
        return new ProgressTrail(OtherTrailId, line, 1m, 1);
    }

    // keep-comment: a straight line across the trail at its middle, so many metres to each side
    private static LineString Across(double metres)
    {
        var middle = TrailWalks.Walk(Trail, 0.5, 0.51, scatterMetres: 0).StartPoint;
        var projection = LocalMetricProjection.CentredOn(middle.Coordinate);
        var degrees = metres / projection.MetresPerDegreeLongitude;
        return GeoPointFactory.FromLonLatPath([new Coordinate(middle.X - degrees, middle.Y), new Coordinate(middle.X + degrees, middle.Y)]);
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
            .ReturnsAsync(lap);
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
        update.Completed.CompletedAt.Should().Be(Now);
        update.Completed.LocalDate.Should().Be(WalkedOn);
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
    public async Task AWholeLapOnTopOfAnEarlierHalf_IsStillASingleHike()
    {
        // Arrange
        Lap(new TrailLap(FirstHalfCovered(), 50m, TrailFingerprint, 4, false, 0));
        Hike(TrailWalks.Walk(Trail, 0, 1));

        // Act
        await RecordAsync();

        // Assert
        var update = _saved.Should().ContainSingle().Which;
        update.Completed.Should().NotBeNull();
        update.Completed.SingleHike.Should().BeTrue();
    }

    [Fact]
    public async Task AnotherTrailOnTheSamePath_GetsTheSharedStretch_BeforeTheChosenOne()
    {
        // Arrange
        Near(Other(TrailWalks.Walk(Trail, 0.4, 0.9, scatterMetres: 0)));
        Hike(TrailWalks.Walk(Trail, 0, 0.65));

        // Act
        await RecordAsync();

        // Assert
        _saved.Select(u => u.TrailId).Should().Equal(OtherTrailId, TrailId);
        _saved[0].CoveragePercent.Should().BeInRange(45m, 55m);
        _saved[0].Completed.Should().BeNull();
    }

    [Fact]
    public async Task AnotherTrailWhollyOnTheWalk_IsCompletedInOneHike()
    {
        // Arrange
        Near(Other(TrailWalks.Walk(Trail, 0.2, 0.6, scatterMetres: 0)));
        Hike(TrailWalks.Walk(Trail, 0, 1));

        // Act
        await RecordAsync();

        // Assert
        var completed = _saved.Should().ContainSingle(u => u.TrailId == OtherTrailId).Which.Completed;
        completed.Should().NotBeNull();
        completed.SingleHike.Should().BeTrue();
        completed.TrailLengthKm.Should().Be(1m);
    }

    [Theory]
    [InlineData(500, false)]
    [InlineData(20, true)]
    public async Task AnotherTrailThatOnlyCrosses_CountsOnlyWhenItIsSoShortThatItIsWalkedWhole(double metresToEachSide, bool counts)
    {
        // Arrange
        Near(Other(Across(metresToEachSide)));
        Hike(TrailWalks.Walk(Trail, 0, 1, scatterMetres: 0));

        // Act
        await RecordAsync();

        // Assert
        _saved.Any(u => u.TrailId == OtherTrailId).Should().Be(counts);
    }

    [Fact]
    public async Task AnotherTrailJustLongerThanTheSharedStretch_CountsOnceEnoughOfItToCompleteItIsWalked()
    {
        // Arrange
        Near(Other(TrailWalks.Walk(Trail, 0.4, 0.449, scatterMetres: 0)));
        Hike(TrailWalks.Walk(Trail, 0.4, 0.4455, scatterMetres: 0));

        // Act
        await RecordAsync();

        // Assert
        _saved.Should().ContainSingle(u => u.TrailId == OtherTrailId).Which.Completed.Should().NotBeNull();
    }

    [Fact]
    public async Task AnotherShortTrailDrawnInZigzag_IsCompleted_WhenItIsWalkedStraight()
    {
        // Arrange
        var projection = LocalMetricProjection.CentredOn(Trail.EnvelopeInternal);
        LineString Line(double zigzagMetres)
        {
            return GeoPointFactory.FromLonLatPath(
                Enumerable.Range(0, 61).Select(i => projection.Unproject(new Coordinate(i * 3, i % 2 == 0 ? 0 : zigzagMetres))));
        }

        Near(Other(Line(zigzagMetres: 1.9)));
        Hike(Line(zigzagMetres: 0));

        // Act
        await RecordAsync();

        // Assert
        _saved.Should().ContainSingle(u => u.TrailId == OtherTrailId).Which.Completed.Should().NotBeNull();
    }

    [Theory]
    [InlineData(0.53)]
    [InlineData(0.518)]
    public async Task AnotherTrailWithTwoLegsSideBySide_DoesNotCount_WhenOnlyOneShortLegIsWalked(double legEnd)
    {
        // Arrange
        var there = TrailWalks.Walk(Trail, 0.5, legEnd, scatterMetres: 0);
        var back = TrailWalks.Walk(Trail, 0.5, legEnd, offsetMetres: 10, scatterMetres: 0);
        Near(Other(TrailWalks.Join(there, GeoPointFactory.FromLonLatPath(back.Coordinates.Reverse()))));
        Hike(there);

        // Act
        await RecordAsync();

        // Assert
        _saved.Should().ContainSingle().Which.TrailId.Should().Be(TrailId);
    }

    [Theory]
    [InlineData(OtherTrailId, TrailId)]
    [InlineData(TrailId, OtherTrailId)]
    public async Task ATrailThatFails_IsLoggedAndRetried_AndTheOtherOneIsStillSaved(int failing, int saved)
    {
        // Arrange
        Near(Other(TrailWalks.Walk(Trail, 0.4, 0.9, scatterMetres: 0)));
        _progress.Setup(r => r.GetLapAsync(UserId, failing, HikeId, It.IsAny<CancellationToken>()))
            .ThrowsAsync(new InvalidOperationException("Broken."));
        Hike(TrailWalks.Walk(Trail, 0, 1));

        // Act
        var result = await RecordAsync();

        // Assert
        result.IsFailure.Should().BeTrue();
        _saved.Should().ContainSingle().Which.TrailId.Should().Be(saved);
        _logger.Entries.Should().ContainSingle().Which.Values["TrailId"].Should().Be(failing);
    }

    [Fact]
    public async Task AHikeAlreadyOnTheChosenTrail_IsStillAddedToTheOthers()
    {
        // Arrange
        Near(Other(TrailWalks.Walk(Trail, 0.4, 0.9, scatterMetres: 0)));
        Lap(new TrailLap(null, 0m, TrailFingerprint, 2, true, 1));
        Hike(TrailWalks.Walk(Trail, 0, 1));

        // Act
        await RecordAsync();

        // Assert
        _saved.Should().ContainSingle().Which.TrailId.Should().Be(OtherTrailId);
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
    public async Task ARedrawnTrail_KeepsWhatWasCoveredBefore_SoTheOtherHalfCompletesIt()
    {
        // Arrange
        Lap(new TrailLap(FirstHalfCovered(), 50m, "an older line", 4, false, 0));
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
        ShouldFailWith(result, 404);
    }
}
