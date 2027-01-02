// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using StigviddAPI;
using static IntegrationTests.AchievementsController.AchievementsTestHost;
using static IntegrationTests.AchievementsController.StraightTrail;

namespace IntegrationTests.AchievementsController;

// keep-comment: the app never got the answer to the first save, and sends the same recording again with another content
public class RetriedWalkIntegrationTests : IClassFixture<StigViddWebApplicationFactory<Program>>
{
    private readonly AchievementsTestHost _host;
    private readonly long _start = NextWalkStart();
    private readonly Guid _recording = Guid.NewGuid();

    public RetriedWalkIntegrationTests(StigViddWebApplicationFactory<Program> factory)
    {
        factory.SeedDatabase();
        _host = new AchievementsTestHost(factory);
        using var db = _host.Db();
        Draw(db);
    }

    private async Task<string> SaveAsync(double to)
    {
        var hike = await _host.SaveHikeAsync(WalkAlong(Stretch(0, to), _start, TrailIdentifier, clientRequestId: _recording), NaturElskaren);
        await _host.ProcessEventsAsync();
        return hike;
    }

    private async Task<Hike> StoredAsync()
    {
        using var db = _host.Db();
        return await db.Hikes.Include(h => h.Metrics).Include(h => h.TrackTimes)
            .SingleAsync(h => h.ClientRequestId == _recording, TestContext.Current.CancellationToken);
    }

    [Fact]
    public async Task ATrimmedWalk_ReplacesTheWholeOne()
    {
        // Arrange
        await _host.TurnOnAsync();
        var whole = await SaveAsync(1);

        // Act
        var trimmed = await SaveAsync(0.5);

        // Assert
        trimmed.Should().Be(whole);
        var stored = await StoredAsync();
        stored.GeoPath.NumPoints.Should().Be(Stretch(0, 0.5).Count);
        stored.HikeLength.Should().BeApproximately(1m, 0.05m);
        stored.TrackTimes.Should().NotBeNull();
        stored.TrackTimes.PointOffsetsSeconds.Should().HaveCount(stored.GeoPath.NumPoints);
        stored.Metrics.Should().NotBeNull();
        stored.Metrics.CountedKm.Should().BeApproximately(1m, 0.05m);
    }

    [Fact]
    public async Task ARenamedWalk_KeepsItsName_WhenItIsSentAgain()
    {
        // Arrange
        await SaveAsync(1);
        using (var db = _host.Db())
        {
            await db.Hikes.Where(h => h.ClientRequestId == _recording)
                .ExecuteUpdateAsync(s => s.SetProperty(h => h.Name, "Med mormor"), TestContext.Current.CancellationToken);
        }

        // Act
        await SaveAsync(0.5);

        // Assert
        (await StoredAsync()).Name.Should().Be("Med mormor");
    }

    [Fact]
    public async Task AWalkContinuedToTheEnd_CountsAllOfIt_AndCompletesTheTrail()
    {
        // Arrange
        await _host.TurnOnAsync();
        await SaveAsync(0.5);

        // Act
        await SaveAsync(1);

        // Assert
        var stored = await StoredAsync();
        stored.Metrics.Should().NotBeNull();
        stored.Metrics.CountedKm.Should().BeApproximately(2m, 0.05m);
        using var db = _host.Db();
        (await db.CompletedTrails.SingleAsync(TestContext.Current.CancellationToken)).TrailId.Should().Be(TrailId);
    }

    [Fact]
    public async Task AWalkThatHasCompletedTheTrail_DoesNotCompleteItTwice()
    {
        // Arrange
        await _host.TurnOnAsync();
        await SaveAsync(0.95);

        // Act
        await SaveAsync(1);

        // Assert
        using var db = _host.Db();
        (await db.CompletedTrails.CountAsync(TestContext.Current.CancellationToken)).Should().Be(1);
    }

    private async Task WalkSharedAsync(string shared, double from, double to, long start, Guid recording)
    {
        await _host.SaveHikeAsync(WalkAlong(Stretch(from, to), start, null, shared, recording), NaturElskaren);
        await _host.ProcessEventsAsync();
    }

    [Fact]
    public async Task AWalkInACompletedLapOfASharedHike_IsNotCountedInTheNext()
    {
        // Arrange
        var shared = await _host.SharedHikeAsync();
        await WalkSharedAsync(shared, 0, 0.55, _start, _recording);
        await WalkSharedAsync(shared, 0.5, 1, NextWalkStart(), Guid.NewGuid());

        // Act
        await WalkSharedAsync(shared, 0, 0.4, _start, _recording);

        // Assert
        using var db = _host.Db();
        var walks = await db.SharedWalks.ToListAsync(TestContext.Current.CancellationToken);
        walks.Should().HaveCount(2).And.OnlyContain(w => w.Covered == null);
        walks.Should().ContainSingle(w => w.Completed);
    }

    [Fact]
    public async Task AContinuedWalkOfASharedHike_CompletesItOnce()
    {
        // Arrange
        var shared = await _host.SharedHikeAsync();

        // Act
        foreach (var to in (double[])[0.5, 0.97, 1])
        {
            await WalkSharedAsync(shared, 0, to, _start, _recording);
        }

        // Assert
        using var after = _host.Db();
        (await after.SharedWalks.SingleAsync(TestContext.Current.CancellationToken)).Completed.Should().BeTrue();
    }
}
