// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data.Entities;
using IntegrationTests.AchievementsController;
using Microsoft.EntityFrameworkCore;
using StigviddAPI;
using System.Net;
using WebDataContracts.RequestModels.Hike;
using static IntegrationTests.AchievementsController.AchievementsTestHost;

namespace IntegrationTests.HikesController;

public class HikeTrackTimesAndMetricsIntegrationTests : IClassFixture<StigViddWebApplicationFactory<Program>>
{
    private readonly AchievementsTestHost _host;

    public HikeTrackTimesAndMetricsIntegrationTests(StigViddWebApplicationFactory<Program> factory)
    {
        factory.SeedDatabase();
        _host = new AchievementsTestHost(factory);
    }

    private async Task<Hike> SaveAsync(string coordinates, int? utcOffsetMinutes = 60, string subject = NaturElskaren)
    {
        var request = new CreateHikeRequest
        {
            Name = $"Tur {Guid.NewGuid():N}"[..20],
            HikeLength = 1000,
            Duration = 60000,
            Coordinates = coordinates,
            UtcOffsetMinutes = utcOffsetMinutes,
        };
        var identifier = await _host.SaveHikeAsync(request, subject);

        using var db = _host.Db();
        return await db.Hikes
            .Include(h => h.TrackTimes)
            .Include(h => h.Metrics)
            .SingleAsync(h => h.Identifier == identifier, TestContext.Current.CancellationToken);
    }

    [Fact]
    public async Task CreateHike_WithTimesAndSegments_StoresThem()
    {
        // Arrange
        var coordinates =
            $"[{{\"longitude\":12.81,\"latitude\":57.62,\"time\":{Start},\"segment\":0}}," +
            $"{{\"longitude\":12.82,\"latitude\":57.63,\"time\":{Start + 3_000},\"segment\":0}}," +
            $"{{\"longitude\":12.83,\"latitude\":57.64,\"time\":{Start + 600_000},\"segment\":1}}]";

        // Act
        var hike = await SaveAsync(coordinates);

        // Assert
        var times = hike.TrackTimes;
        times.Should().NotBeNull();
        times.StartedAt.Should().Be(new DateTime(2026, 12, 5, 10, 0, 0, DateTimeKind.Utc));
        times.UtcOffsetMinutes.Should().Be(60);
        times.PointOffsetsSeconds.Should().Equal(0, 3, 600);
        times.SegmentStarts.Should().Equal(0, 2);
    }

    [Fact]
    public async Task CreateHike_WithTimesAndSegments_CountsOnlyTheWalkedSegments()
    {
        // Arrange: 1.26 km walked in 20 minutes, then a pause
        var coordinates =
            $"[{{\"longitude\":12.81,\"latitude\":57.62,\"time\":{Start},\"segment\":0}}," +
            $"{{\"longitude\":12.82,\"latitude\":57.63,\"time\":{Start + 1_200_000},\"segment\":0}}," +
            $"{{\"longitude\":12.83,\"latitude\":57.64,\"time\":{Start + 1_800_000},\"segment\":1}}]";
        var walked = (decimal)PathMetrics.LengthMetres(Utilities.GeoPath((12.81, 57.62), (12.82, 57.63))) / 1000m;

        // Act
        var hike = await SaveAsync(coordinates);

        // Assert
        var metrics = hike.Metrics;
        metrics.Should().NotBeNull();
        metrics.StartedAt.Should().Be(new DateTime(2026, 12, 5, 10, 0, 0, DateTimeKind.Utc));
        metrics.UtcOffsetMinutes.Should().Be(60);
        metrics.CountedKm.Should().BeApproximately(walked, 0.01m);
    }

    // keep-comment: points due north from 57.62, 12.81; each leg is (steps, metres a step, seconds a step)
    private static string Track(params (int Steps, double Metres, int Seconds)[] legs)
    {
        return TrackFrom(Start, legs);
    }

    private static string TrackFrom(long start, params (int Steps, double Metres, int Seconds)[] legs)
    {
        const double MetresPerDegreeLatitude = 111_320;
        var latitude = 57.62;
        var time = start;
        var points = new List<string> { Point(latitude, time) };

        foreach (var (steps, metres, seconds) in legs)
        {
            for (var i = 0; i < steps; i++)
            {
                latitude += metres / MetresPerDegreeLatitude;
                time += seconds * 1000L;
                points.Add(Point(latitude, time));
            }
        }

        return $"[{string.Join(',', points)}]";
    }

    private static string Point(double latitude, long time)
    {
        return string.Create(
            System.Globalization.CultureInfo.InvariantCulture,
            $"{{\"longitude\":12.81,\"latitude\":{latitude},\"time\":{time},\"segment\":0}}");
    }

    [Fact]
    public async Task CreateHike_WithACarRide_IsSavedWithoutTheRideInItsKm()
    {
        // Arrange: 500 m walked, 1.4 km by car at 50 km/h, 500 m walked
        var coordinates = Track((50, 10, 7), (100, 14, 1), (50, 10, 7));

        // Act
        var hike = await SaveAsync(coordinates);

        // Assert
        var metrics = hike.Metrics;
        metrics.Should().NotBeNull();
        metrics.CountedKm.Should().BeInRange(0.8m, 1.01m);
    }

    [Fact]
    public async Task CreateHike_TheSamePathSentTwiceWithoutTimes_SavesBothButCountsItOnce()
    {
        // Arrange
        const string Coordinates = "[{\"latitude\":57.62,\"longitude\":12.81},{\"latitude\":57.621,\"longitude\":12.81}]";
        var first = await SaveAsync(Coordinates, null);

        // Act
        var second = await SaveAsync(Coordinates, null);

        // Assert
        second.Id.Should().NotBe(first.Id);
        var firstMetrics = first.Metrics;
        var secondMetrics = second.Metrics;
        firstMetrics.Should().NotBeNull();
        secondMetrics.Should().NotBeNull();
        firstMetrics.CountedKm.Should().BeGreaterThan(0m);
        secondMetrics.CountedKm.Should().Be(0m);
    }

    [Fact]
    public async Task CreateHike_TheSameWalkByTwoPeople_CountsForBoth()
    {
        // Arrange: two friends walk together and both record it
        await SaveAsync(Track((100, 10, 7)));

        // Act
        var friend = await SaveAsync(Track((100, 10, 7)), subject: VandrarVennen);

        // Assert
        var metrics = friend.Metrics;
        metrics.Should().NotBeNull();
        metrics.CountedKm.Should().BeApproximately(1m, 0.01m);
    }

    [Fact]
    public async Task CreateHike_TheSameWalkFromTwoDevices_SavesBothButCountsItOnce()
    {
        // Arrange: the phone and a watch record the same walk with slightly different points
        var phone = await SaveAsync(Track((100, 10, 7)));

        // Act
        var watch = await SaveAsync(TrackFrom(Start + 2_000, (101, 9.9, 7)));

        // Assert
        watch.Id.Should().NotBe(phone.Id);
        var metrics = watch.Metrics;
        metrics.Should().NotBeNull();
        metrics.CountedKm.Should().Be(0m);
    }

    [Fact]
    public async Task CreateHike_TheSameWalkStartedOnEachSideOfMidnight_CountsItOnce()
    {
        // Arrange: midnight at UTC+1 falls between the phone's start and the watch's
        var midnight = new DateTimeOffset(2026, 11, 20, 23, 0, 0, TimeSpan.Zero).ToUnixTimeMilliseconds();
        var phone = await SaveAsync(TrackFrom(midnight - 5_000, (100, 10, 7)));

        // Act
        var watch = await SaveAsync(TrackFrom(midnight + 5_000, (101, 9.9, 7)));

        // Assert
        var phoneMetrics = phone.Metrics;
        var watchMetrics = watch.Metrics;
        phoneMetrics.Should().NotBeNull();
        watchMetrics.Should().NotBeNull();
        watchMetrics.LocalDate.Should().Be(phoneMetrics.LocalDate.AddDays(1));
        watchMetrics.CountedKm.Should().Be(0m);
    }

    [Fact]
    public async Task CreateHike_TwoHikesTheSameDay_CountsBoth()
    {
        // Arrange: the same route walked again in the afternoon; GPS never gives the same points twice
        await SaveAsync(Track((100, 10, 7)));

        // Act
        var later = await SaveAsync(TrackFrom(Start + 5 * 3_600_000L, (99, 10, 7)));

        // Assert
        var metrics = later.Metrics;
        metrics.Should().NotBeNull();
        metrics.CountedKm.Should().BeApproximately(0.99m, 0.01m);
    }

    [Fact]
    public async Task CreateHike_InTheOldFormat_CountsTheShorterOfPathAndReportedLength()
    {
        // Act
        var hike = await SaveAsync("[{\"latitude\":57.62,\"longitude\":12.81},{\"latitude\":57.64,\"longitude\":12.83}]", null);

        // Assert
        var metrics = hike.Metrics;
        metrics.Should().NotBeNull();
        metrics.StartedAt.Should().BeNull();
        metrics.CountedKm.Should().Be(1m);
    }

    [Fact]
    public async Task CreateHike_InTheOldFormat_IsSavedWithoutTimes()
    {
        // Act
        var hike = await SaveAsync("[{\"latitude\":57.62,\"longitude\":12.81},{\"latitude\":57.64,\"longitude\":12.83}]", null);

        // Assert
        hike.GeoPath.NumPoints.Should().Be(2);
        hike.TrackTimes.Should().BeNull();
    }

    [Theory]
    [InlineData("[{\"longitude\":12.81,\"latitude\":57.62,\"time\":1796464803000,\"segment\":0},{\"longitude\":12.83,\"latitude\":57.64,\"time\":1796464800000,\"segment\":0}]")]
    [InlineData("[{\"longitude\":12.81,\"latitude\":57.62,\"time\":1796464800000.5,\"segment\":0},{\"longitude\":12.83,\"latitude\":57.64,\"time\":1796464803000,\"segment\":0}]")]
    [InlineData("[{\"longitude\":12.81,\"latitude\":57.62,\"time\":1796464800000,\"segment\":1},{\"longitude\":12.83,\"latitude\":57.64,\"time\":1796464803000,\"segment\":0}]")]
    [InlineData("[{\"longitude\":12.81,\"latitude\":57.62,\"time\":1796464800000,\"segment\":0},{\"longitude\":12.83,\"latitude\":57.64}]")]
    [InlineData("[{\"longitude\":12.81,\"latitude\":57.62,\"time\":253402300740000,\"segment\":0},{\"longitude\":12.83,\"latitude\":57.64,\"time\":253402300743000,\"segment\":0}]")]
    public async Task CreateHike_WithTimesItCannotTrust_IsSavedWithoutTimes(string coordinates)
    {
        // Act
        var hike = await SaveAsync(coordinates);

        // Assert
        hike.GeoPath.NumPoints.Should().Be(2);
        hike.TrackTimes.Should().BeNull();
    }

    [Fact]
    public async Task DeleteHike_ThatIsNotShared_RemovesItsTimesAndMetrics()
    {
        // Arrange
        var hike = await SaveAsync(
            $"[{{\"longitude\":12.81,\"latitude\":57.62,\"time\":{Start},\"segment\":0}},{{\"longitude\":12.83,\"latitude\":57.64,\"time\":{Start + 3_000},\"segment\":0}}]");

        // Act
        var response = await _host.Client().DeleteAsync($"{HikesUrl}{hike.Identifier}", TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.NoContent);
        using var db = _host.Db();
        (await db.HikeTrackTimes.AnyAsync(t => t.HikeId == hike.Id, TestContext.Current.CancellationToken)).Should().BeFalse();
        (await db.HikeMetrics.AnyAsync(m => m.HikeId == hike.Id, TestContext.Current.CancellationToken)).Should().BeFalse();
    }

    [Fact]
    public async Task DeleteHike_ThatIsShared_KeepsTheHikeForTheRecipientButRemovesTheOwnersTimesAndMetrics()
    {
        // Arrange
        var hike = await SaveAsync(
            $"[{{\"longitude\":12.81,\"latitude\":57.62,\"time\":{Start},\"segment\":0}},{{\"longitude\":12.83,\"latitude\":57.64,\"time\":{Start + 3_000},\"segment\":0}}]");
        using (var db = _host.Db())
        {
            db.HikeShares.Add(new HikeShare { HikeId = hike.Id, SharedWithId = VandrarVennenId, SharedById = hike.UserId });
            await db.SaveChangesAsync(TestContext.Current.CancellationToken);
        }

        // Act
        var response = await _host.Client().DeleteAsync($"{HikesUrl}{hike.Identifier}", TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.NoContent);
        using var after = _host.Db();
        (await after.Hikes.AnyAsync(h => h.Id == hike.Id, TestContext.Current.CancellationToken)).Should().BeTrue();
        (await after.HikeTrackTimes.AnyAsync(t => t.HikeId == hike.Id, TestContext.Current.CancellationToken)).Should().BeFalse();
        (await after.HikeMetrics.AnyAsync(m => m.HikeId == hike.Id, TestContext.Current.CancellationToken)).Should().BeFalse();
    }

    [Fact]
    public async Task DeleteHike_ThatIsShared_KeepsTheOwnersCompletionsButUnlinksThemFromTheHike()
    {
        // Arrange
        var ctoken = TestContext.Current.CancellationToken;
        var hike = await SaveAsync(
            $"[{{\"longitude\":12.81,\"latitude\":57.62,\"time\":{Start},\"segment\":0}},{{\"longitude\":12.83,\"latitude\":57.64,\"time\":{Start + 3_000},\"segment\":0}}]");
        hike.UserId.Should().Be(NaturElskarenId);
        int trailId;
        using (var db = _host.Db())
        {
            trailId = await db.Trails.Select(t => t.Id).FirstAsync(ctoken);
            db.HikeShares.Add(new HikeShare { HikeId = hike.Id, SharedWithId = VandrarVennenId, SharedById = NaturElskarenId });
            db.TrailProgressHikes.Add(new TrailProgressHike { TrailId = trailId, HikeId = hike.Id, UserId = NaturElskarenId });
            db.CompletedTrails.Add(new CompletedTrail { UserId = NaturElskarenId, TrailId = trailId, HikeId = hike.Id, Coverage = 95m, CompletedAt = DateTime.UtcNow, SingleHike = true, TrailLengthKm = 3m });
            db.SharedWalks.Add(new SharedWalk { UserId = NaturElskarenId, SharedHikeId = hike.Id + 1, WalkedHikeId = hike.Id, Completed = true });
            await db.SaveChangesAsync(ctoken);
        }

        // Act
        var response = await _host.Client().DeleteAsync($"{HikesUrl}{hike.Identifier}", ctoken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.NoContent);
        using var after = _host.Db();
        (await after.TrailProgressHikes.AnyAsync(p => p.HikeId == hike.Id, ctoken)).Should().BeFalse();
        var completed = await after.CompletedTrails.SingleAsync(c => c.UserId == NaturElskarenId && c.TrailId == trailId, ctoken);
        completed.HikeId.Should().BeNull();
        (await after.SharedWalks.SingleAsync(ctoken)).WalkedHikeId.Should().BeNull();
    }
}
