// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Core.Interfaces.Repositories.Achievements;
using Core.Interfaces.Repositories.Achievements.Models;
using Core.Interfaces.Repositories.Hikes.Models;
using Core.Interfaces.Services.Achievements;
using Core.Repositories;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using StigviddAPI;
using System.Net;
using System.Net.Http.Json;
using WebDataContracts.ResponseModels.Achievement;
using static IntegrationTests.AchievementsController.AchievementsTestHost;

namespace IntegrationTests.AchievementsController;

public class TrailProgressIntegrationTests : IClassFixture<StigViddWebApplicationFactory<Program>>
{
    private const string TrailIdentifier = "11a1b2c3-d4e5-4f6a-7b8c-9d0e1f2a3b4c";
    private const int TrailId = 1;
    private const double Longitude = 15.0;
    private const double SouthLatitude = 58.0;

    // keep-comment: a straight trail 2 km north; a degree of latitude is about 111 km
    private const double NorthLatitude = 58.018;

    // keep-comment: the gap between the points of a walk, in degrees of latitude
    private const double TwentyMetres = 0.00018;

    private readonly StigViddWebApplicationFactory<Program> _factory;
    private readonly AchievementsTestHost _host;

    public TrailProgressIntegrationTests(StigViddWebApplicationFactory<Program> factory)
    {
        _factory = factory;
        _factory.SeedDatabase();
        _host = new AchievementsTestHost(factory);
        DrawTheTrail();
    }

    private void DrawTheTrail()
    {
        using var db = _host.Db();
        var trail = db.Trails.Single(t => t.Id == TrailId);
        trail.GeoPath = Utilities.GeoPath([.. Enumerable.Range(0, 21).Select(i => (Longitude, SouthLatitude + (NorthLatitude - SouthLatitude) * i / 20))]);
        trail.TrailLength = 2.0m;
        trail.Classification = 1;
        db.SaveChanges();
    }

    private static List<(double, double)> Stretch(double fromFraction, double toFraction)
    {
        var from = SouthLatitude + (NorthLatitude - SouthLatitude) * fromFraction;
        var to = SouthLatitude + (NorthLatitude - SouthLatitude) * toFraction;
        var count = (int)Math.Round((to - from) / TwentyMetres);
        return [.. Enumerable.Range(0, count + 1).Select(i => (Longitude, from + (to - from) * i / count))];
    }

    private async Task<TrailProgressResponse> ProgressAsync(string trailIdentifier = TrailIdentifier)
    {
        var response = await _host.Client().GetAsync($"/api/v1/achievements/trails/{trailIdentifier}/progress", TestContext.Current.CancellationToken);
        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var body = await response.Content.ReadFromJsonAsync<TrailProgressResponse>(TestContext.Current.CancellationToken);
        body.Should().NotBeNull();
        return body;
    }

    private async Task<List<CompletedTrail>> CompletedAsync()
    {
        using var db = _host.Db();
        return await db.CompletedTrails.Where(c => c.UserId == NaturElskarenId).ToListAsync(TestContext.Current.CancellationToken);
    }

    [Fact]
    public async Task TheWholeTrailInOneHike_CompletesIt_AsASingleHike()
    {
        // Arrange
        await _host.TurnOnAsync();

        // Act
        var hike = await _host.WalkAlongAsync(Stretch(0, 1), TrailIdentifier);
        await _host.ProcessEventsAsync();

        // Assert
        var completed = (await CompletedAsync()).Should().ContainSingle().Which;
        completed.SingleHike.Should().BeTrue();
        completed.TrailId.Should().Be(TrailId);
        completed.TrailLengthKm.Should().Be(2.0m);
        completed.Classification.Should().Be(1);
        using var db = _host.Db();
        completed.HikeId.Should().Be(await db.Hikes.Where(h => h.Identifier == hike).Select(h => h.Id).SingleAsync(TestContext.Current.CancellationToken));

        var progress = await ProgressAsync();
        progress.TimesCompleted.Should().Be(1);
        progress.CoveragePercent.Should().Be(0m);
        progress.CoveredParts.Should().BeEmpty();
    }

    [Fact]
    public async Task TwoHalvesOnTwoHikes_CompleteIt_NotAsASingleHike()
    {
        // Arrange
        await _host.TurnOnAsync();

        // Act
        await _host.WalkAlongAsync(Stretch(0, 0.55), TrailIdentifier);
        await _host.ProcessEventsAsync();
        var halfway = await ProgressAsync();
        await _host.WalkAlongAsync(Stretch(0.5, 1), TrailIdentifier);
        await _host.ProcessEventsAsync();

        // Assert
        halfway.CoveragePercent.Should().BeInRange(50m, 60m);
        halfway.CoveredParts.Should().ContainSingle().Which.Should().HaveCountGreaterThanOrEqualTo(2);
        (await CompletedAsync()).Should().ContainSingle().Which.SingleHike.Should().BeFalse();
    }

    [Fact]
    public async Task TwoHalvesSavedTogether_CompleteItOnce()
    {
        // Arrange
        await _host.TurnOnAsync();

        // Act
        await _host.WalkAlongAsync(Stretch(0, 0.55), TrailIdentifier);
        await _host.WalkAlongAsync(Stretch(0.5, 1), TrailIdentifier);
        await _host.ProcessEventsAsync();

        // Assert
        (await CompletedAsync()).Should().ContainSingle().Which.SingleHike.Should().BeFalse();
        (await ProgressAsync()).CoveragePercent.Should().Be(0m);
    }

    [Fact]
    public async Task ARetriedEvent_DoesNotAddTheHikeTwice()
    {
        // Arrange
        await _host.TurnOnAsync();
        var hike = await _host.WalkAlongAsync(Stretch(0, 0.5), TrailIdentifier);
        await _host.ProcessEventsAsync();
        var before = await ProgressAsync();

        // Act
        using var scope = _factory.Services.CreateScope();
        var result = await scope.ServiceProvider.GetRequiredService<ITrailProgressService>()
            .RecordAsync(new HikeSaved(hike, NaturElskarenId, TrailIdentifier), TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        (await ProgressAsync()).CoveragePercent.Should().Be(before.CoveragePercent);
        using var db = _host.Db();
        (await db.TrailProgressHikes.CountAsync(TestContext.Current.CancellationToken)).Should().Be(1);
    }

    [Fact]
    public async Task TwoWritersOnTheSameLap_TheSecondIsAConflict()
    {
        // Arrange
        await _host.TurnOnAsync();
        var first = await _host.WalkAlongAsync(Stretch(0, 0.3), TrailIdentifier);
        var second = await _host.WalkAlongAsync(Stretch(0.3, 0.6), TrailIdentifier);
        await _host.ProcessEventsAsync();
        using var scope = _factory.Services.CreateScope();
        var repository = scope.ServiceProvider.GetRequiredService<ITrailProgressRepository>();
        var lap = await repository.GetLapAsync(NaturElskarenId, TrailId, null,TestContext.Current.CancellationToken);
        lap.Value.Should().NotBeNull();
        using var db = _host.Db();
        var hikeIds = await db.Hikes.Where(h => h.Identifier == first || h.Identifier == second).Select(h => h.Id).ToListAsync(TestContext.Current.CancellationToken);
        await db.TrailProgressHikes.ExecuteDeleteAsync(TestContext.Current.CancellationToken);

        TrailLapUpdate Update(int hikeId)
        {
            return new TrailLapUpdate(NaturElskarenId, TrailId, hikeId, lap.Value.Covered, 40m, "fingerprint", DateTime.UtcNow, lap.Value.Version, null);
        }

        // Act
        var winner = await repository.SaveLapAsync(Update(hikeIds[0]), TestContext.Current.CancellationToken);
        var loser = await repository.SaveLapAsync(Update(hikeIds[1]), TestContext.Current.CancellationToken);

        // Assert
        winner.Status.Should().Be(RepositoryResultStatus.Success);
        loser.Status.Should().Be(RepositoryResultStatus.Conflict);
    }

    [Fact]
    public async Task ADeletedHike_LeavesTheCompletedLap()
    {
        // Arrange
        await _host.TurnOnAsync();
        var hike = await _host.WalkAlongAsync(Stretch(0, 1), TrailIdentifier);
        await _host.ProcessEventsAsync();

        // Act
        await _host.DeleteHikeAsync(hike);

        // Assert
        (await CompletedAsync()).Should().ContainSingle().Which.HikeId.Should().BeNull();
    }

    [Fact]
    public async Task ARedrawnTrail_DoesNotChangeWhatWasCompleted_AndCountsAgainstTheNewLine()
    {
        // Arrange
        await _host.TurnOnAsync();
        await _host.WalkAlongAsync(Stretch(0, 1), TrailIdentifier);
        await _host.WalkAlongAsync(Stretch(0, 0.5), TrailIdentifier);
        await _host.ProcessEventsAsync();

        // Act
        using (var db = _host.Db())
        {
            var trail = await db.Trails.SingleAsync(t => t.Id == TrailId, TestContext.Current.CancellationToken);
            trail.GeoPath = Utilities.GeoPath([.. Stretch(0, 0.5)]);
            trail.TrailLength = 1.0m;
            trail.Classification = 3;
            await db.SaveChangesAsync(TestContext.Current.CancellationToken);
        }

        // Assert
        var completed = (await CompletedAsync()).Should().ContainSingle().Which;
        completed.TrailLengthKm.Should().Be(2.0m);
        completed.Classification.Should().Be(1);
        (await ProgressAsync()).CoveragePercent.Should().BeGreaterThanOrEqualTo(95m);
    }

    [Fact]
    public async Task ADeletedTrail_TakesItsProgress_AndLeavesTheCompletedLap()
    {
        // Arrange
        await _host.TurnOnAsync();
        await _host.WalkAlongAsync(Stretch(0, 1), TrailIdentifier);
        await _host.WalkAlongAsync(Stretch(0, 0.5), TrailIdentifier);
        await _host.ProcessEventsAsync();

        // Act
        using var db = _host.Db();
        await db.Trails.Where(t => t.Id == TrailId).ExecuteDeleteAsync(TestContext.Current.CancellationToken);

        // Assert
        (await db.TrailProgress.CountAsync(TestContext.Current.CancellationToken)).Should().Be(0);
        (await db.TrailProgressHikes.CountAsync(TestContext.Current.CancellationToken)).Should().Be(0);
        var completed = (await CompletedAsync()).Should().ContainSingle().Which;
        completed.TrailId.Should().BeNull();
        completed.TrailLengthKm.Should().Be(2.0m);
    }

    [Fact]
    public async Task WithAchievementsOff_NothingIsRecordedOrShown()
    {
        // Act
        await _host.WalkAlongAsync(Stretch(0, 1), TrailIdentifier);
        await _host.ProcessEventsAsync();

        // Assert
        (await CompletedAsync()).Should().BeEmpty();
        var progress = await ProgressAsync();
        progress.CoveragePercent.Should().Be(0m);
        progress.TimesCompleted.Should().Be(0);
    }

    [Fact]
    public async Task DeletingAllAchievementData_RemovesTheTrailProgressToo()
    {
        // Arrange
        await _host.TurnOnAsync();
        await _host.WalkAlongAsync(Stretch(0, 1), TrailIdentifier);
        await _host.WalkAlongAsync(Stretch(0, 0.3), TrailIdentifier);
        await _host.ProcessEventsAsync();

        // Act
        var response = await _host.Client().DeleteAsync("/api/v1/achievements", TestContext.Current.CancellationToken);

        // Assert
        response.IsSuccessStatusCode.Should().BeTrue();
        using var db = _host.Db();
        (await db.TrailProgress.CountAsync(p => p.UserId == NaturElskarenId, TestContext.Current.CancellationToken)).Should().Be(0);
        (await db.TrailProgressHikes.CountAsync(h => h.UserId == NaturElskarenId, TestContext.Current.CancellationToken)).Should().Be(0);
        (await db.CompletedTrails.CountAsync(c => c.UserId == NaturElskarenId, TestContext.Current.CancellationToken)).Should().Be(0);
    }

    [Fact]
    public async Task ALapSavedAfterDeletingAll_IsNotStored()
    {
        // Arrange: the lap was read while achievements were on
        await _host.TurnOnAsync();
        var hike = await _host.WalkAlongAsync(Stretch(0, 0.3), TrailIdentifier);
        await _host.Client().DeleteAsync("/api/v1/achievements", TestContext.Current.CancellationToken);
        using var db = _host.Db();
        var hikeId = await db.Hikes.Where(h => h.Identifier == hike).Select(h => h.Id).SingleAsync(TestContext.Current.CancellationToken);
        using var scope = _factory.Services.CreateScope();

        // Act
        var saved = await scope.ServiceProvider.GetRequiredService<ITrailProgressRepository>().SaveLapAsync(
            new TrailLapUpdate(NaturElskarenId, TrailId, hikeId, null, 30m, "fingerprint", DateTime.UtcNow, null, null), TestContext.Current.CancellationToken);

        // Assert
        saved.IsSuccess.Should().BeTrue();
        (await db.TrailProgress.CountAsync(p => p.UserId == NaturElskarenId, TestContext.Current.CancellationToken)).Should().Be(0);
        (await db.TrailProgressHikes.CountAsync(h => h.UserId == NaturElskarenId, TestContext.Current.CancellationToken)).Should().Be(0);
    }

    [Fact]
    public async Task TheProgressOfAnUnknownTrail_IsNotFound()
    {
        // Act
        var response = await _host.Client().GetAsync("/api/v1/achievements/trails/unknown/progress", TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task SomeoneElsesProgress_IsNotShown()
    {
        // Arrange
        await _host.TurnOnAsync();
        await _host.TurnOnAsync(VandrarVennen);
        await _host.WalkAlongAsync(Stretch(0, 0.5), TrailIdentifier, VandrarVennen);
        await _host.ProcessEventsAsync();

        // Act
        var mine = await ProgressAsync();

        // Assert
        mine.CoveragePercent.Should().Be(0m);
    }
}
