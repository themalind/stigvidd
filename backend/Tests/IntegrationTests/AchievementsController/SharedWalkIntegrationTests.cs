// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data.Entities;
using Infrastructure.Enums;
using Microsoft.EntityFrameworkCore;
using StigviddAPI;
using System.Net;
using System.Net.Http.Json;
using WebDataContracts.ResponseModels.Achievement;
using static IntegrationTests.AchievementsController.AchievementsTestHost;
using static IntegrationTests.AchievementsController.StraightTrail;

namespace IntegrationTests.AchievementsController;

// keep-comment: VandrarVennen walks 2 km north and shares the hike, and NaturElskaren walks it with "Gå promenaden"
public class SharedWalkIntegrationTests : IClassFixture<StigViddWebApplicationFactory<Program>>
{
    private readonly AchievementsTestHost _host;

    public SharedWalkIntegrationTests(StigViddWebApplicationFactory<Program> factory)
    {
        factory.SeedDatabase();
        _host = new AchievementsTestHost(factory);
    }

    private async Task<string> WalkAsync(string sharedHike, double from, double to)
    {
        var hike = await _host.WalkAlongAsync(Stretch(from, to), null, sharedHikeIdentifier: sharedHike);
        await _host.ProcessEventsAsync();
        return hike;
    }

    private async Task<TrailProgressResponse> ProgressAsync(string sharedHike)
    {
        var body = await _host.Client().GetFromJsonAsync<TrailProgressResponse>(
            $"{AchievementsUrl}/shared-hikes/{sharedHike}/progress", TestContext.Current.CancellationToken);
        body.Should().NotBeNull();
        return body;
    }

    private async Task<List<SharedWalk>> WalksAsync()
    {
        using var db = _host.Db();
        return await db.SharedWalks.OrderBy(w => w.Id).ToListAsync(TestContext.Current.CancellationToken);
    }

    [Fact]
    public async Task TheWholeHike_CompletesIt_AndUnlocksTheBadge()
    {
        // Arrange
        var shared = await _host.SharedHikeAsync();

        // Act
        await WalkAsync(shared, 0, 1);

        // Assert
        var progress = await ProgressAsync(shared);
        progress.TimesCompleted.Should().Be(1);
        progress.CoveragePercent.Should().Be(0m);
        (await _host.AchievementsOf(NaturElskarenId)).Select(a => a.Key).Should().Contain("walks.shared.1");

        var badges = await _host.Client().GetFromJsonAsync<AchievementsResponse>(AchievementsUrl, TestContext.Current.CancellationToken);
        badges.Should().NotBeNull();
        var hikes = badges.Achievements.Should().ContainSingle(a => a.Key == "walks.shared.3").Which.SharedHikes;
        hikes.Should().NotBeNull();
        hikes.Should().ContainSingle(h => h.Identifier == shared).Which.Completed.Should().BeTrue();
    }

    [Fact]
    public async Task TwoHalves_CompleteIt_AndTheNextLapStartsEmpty()
    {
        // Arrange
        var shared = await _host.SharedHikeAsync();

        // Act
        await WalkAsync(shared, 0, 0.55);
        var halfway = await ProgressAsync(shared);
        await WalkAsync(shared, 0.5, 1);
        await WalkAsync(shared, 0, 0.3);

        // Assert
        halfway.CoveragePercent.Should().BeInRange(50m, 60m);
        halfway.CoveredParts.Should().ContainSingle();
        (await WalksAsync()).Select(w => w.Completed).Should().Equal(false, true, false);
        var next = await ProgressAsync(shared);
        next.CoveragePercent.Should().BeInRange(25m, 35m);
        next.TimesCompleted.Should().Be(1);
    }

    [Fact]
    public async Task AHikeSharedButNotAccepted_CountsNothing_AndIsNotFound()
    {
        // Arrange
        var shared = await _host.SharedHikeAsync(HikeShareStatus.Pending);

        // Act
        await WalkAsync(shared, 0, 1);

        // Assert
        (await WalksAsync()).Should().BeEmpty();
        var response = await _host.Client().GetAsync($"{AchievementsUrl}/shared-hikes/{shared}/progress", TestContext.Current.CancellationToken);
        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }

    [Fact]
    public async Task AWalkedHike_IsHidden_WhenTheUserBlocksWhoSharedIt_ButStillCounts()
    {
        // Arrange
        var shared = await _host.SharedHikeAsync();
        await WalkAsync(shared, 0, 1);
        using (var db = _host.Db())
        {
            db.UserBlocks.Add(new UserBlock { BlockerUserId = NaturElskarenId, BlockedUserId = VandrarVennenId });
            await db.SaveChangesAsync(TestContext.Current.CancellationToken);
        }

        // Act
        var progress = await _host.Client().GetAsync($"{AchievementsUrl}/shared-hikes/{shared}/progress", TestContext.Current.CancellationToken);
        var badges = await _host.Client().GetFromJsonAsync<AchievementsResponse>(AchievementsUrl, TestContext.Current.CancellationToken);

        // Assert
        progress.StatusCode.Should().Be(HttpStatusCode.NotFound);
        badges.Should().NotBeNull();
        var badge = badges.Achievements.Should().ContainSingle(a => a.Key == "walks.shared.3").Which;
        badge.SharedHikes.Should().NotBeNull().And.BeEmpty();
        badge.Progress.Should().NotBeNull();
        badge.Progress.Current.Should().Be(1m);
    }

    [Fact]
    public async Task APlainRecordingAlongIt_CountsNothing()
    {
        // Arrange
        await _host.SharedHikeAsync();

        // Act
        await _host.WalkAlongAsync(Stretch(0, 1), null);
        await _host.ProcessEventsAsync();

        // Assert
        (await WalksAsync()).Should().BeEmpty();
    }

    [Fact]
    public async Task AWalkElsewhere_CountsNothing()
    {
        // Arrange
        var shared = await _host.SharedHikeAsync();

        // Act
        await _host.WalkAlongAsync([.. Stretch(0, 1).Select(p => (p.Item1 + 1, p.Item2))], null, sharedHikeIdentifier: shared);
        await _host.ProcessEventsAsync();

        // Assert
        (await WalksAsync()).Should().BeEmpty();
    }

    [Fact]
    public async Task ATrailAlongIt_GetsTheWalkToo()
    {
        // Arrange
        using (var db = _host.Db())
        {
            Draw(db);
        }

        var shared = await _host.SharedHikeAsync();

        // Act
        await WalkAsync(shared, 0, 1);

        // Assert
        using var after = _host.Db();
        (await after.CompletedTrails.SingleAsync(TestContext.Current.CancellationToken)).TrailId.Should().Be(TrailId);
    }

    [Fact]
    public async Task CompletedWalks_StillCount_WhenTheirHikesAreGone()
    {
        // Arrange
        var first = await _host.SharedHikeAsync();
        var firstWalked = await WalkAsync(first, 0, 1);
        var second = await _host.SharedHikeAsync();
        var secondWalked = await WalkAsync(second, 0.03, 1);
        string[] gone = [first, firstWalked, second, secondWalked];

        // Act
        using (var db = _host.Db())
        {
            await db.Hikes.Where(h => gone.Contains(h.Identifier)).ExecuteDeleteAsync(TestContext.Current.CancellationToken);
        }

        // Assert
        (await WalksAsync()).Should().HaveCount(2).And.OnlyContain(w => w.WalkedHikeId == null);
        var badges = await _host.Client().GetFromJsonAsync<AchievementsResponse>(AchievementsUrl, TestContext.Current.CancellationToken);
        badges.Should().NotBeNull();
        var progress = badges.Achievements.Should().ContainSingle(a => a.Key == "walks.shared.3").Which.Progress;
        progress.Should().NotBeNull();
        progress.Current.Should().Be(2m);
    }

    [Fact]
    public async Task ADeletedHike_LeavesWhatWasWalked_SoTheRestCompletesIt()
    {
        // Arrange
        var shared = await _host.SharedHikeAsync();
        var walked = await WalkAsync(shared, 0, 0.55);

        // Act
        await _host.DeleteHikeAsync(walked);
        var afterDelete = await ProgressAsync(shared);
        await WalkAsync(shared, 0.5, 1);

        // Assert
        afterDelete.CoveragePercent.Should().BeInRange(50m, 60m);
        (await ProgressAsync(shared)).TimesCompleted.Should().Be(1);
    }

    [Fact]
    public async Task ACompletedHike_KeepsNoStretches()
    {
        // Arrange
        var shared = await _host.SharedHikeAsync();

        // Act
        await WalkAsync(shared, 0, 0.55);
        await WalkAsync(shared, 0.5, 1);

        // Assert
        (await WalksAsync()).Should().HaveCount(2).And.OnlyContain(w => w.Covered == null);
    }

    [Fact]
    public async Task RemovingTheSharedHike_RemovesItsStretches_ButNotThoseOfOthers()
    {
        // Arrange
        var removed = await _host.SharedHikeAsync();
        await WalkAsync(removed, 0, 0.55);
        var kept = await _host.SharedHikeAsync();
        await WalkAsync(kept, 0, 0.5);

        // Act
        var response = await _host.Client().DeleteAsync($"/api/v1/hikesharerecipient/{removed}", TestContext.Current.CancellationToken);

        // Assert
        response.IsSuccessStatusCode.Should().BeTrue();
        (await WalksAsync()).Select(w => w.Covered == null).Should().Equal(true, false);
    }

    [Fact]
    public async Task DeletingAllAchievements_RemovesTheWalks()
    {
        // Arrange
        await WalkAsync(await _host.SharedHikeAsync(), 0, 1);

        // Act
        var response = await _host.Client().DeleteAsync(AchievementsUrl, TestContext.Current.CancellationToken);

        // Assert
        response.IsSuccessStatusCode.Should().BeTrue();
        (await WalksAsync()).Should().BeEmpty();
    }
}
