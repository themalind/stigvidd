// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Core.DomainEvents;
using Infrastructure.Data.Entities;
using Infrastructure.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using StigviddAPI;
using System.Net.Http.Json;
using WebDataContracts.ResponseModels.Achievement;
using static IntegrationTests.AchievementsController.AchievementsTestHost;
using static IntegrationTests.AchievementsController.StraightTrail;

namespace IntegrationTests.AchievementsController;

// keep-comment: in the seed, the area Dalsjöfors (1) holds only the trail walked here, and Viskafors (2) has no trail
public class TrailBadgesIntegrationTests : IClassFixture<StigViddWebApplicationFactory<Program>>
{
    private const string DalsjoforsBadge = "area.complete.1";
    private const string ViskaforsBadge = "area.complete.2";
    private const int StorsjoledenId = 2;

    private readonly StigViddWebApplicationFactory<Program> _factory;
    private readonly AchievementsTestHost _host;

    public TrailBadgesIntegrationTests(StigViddWebApplicationFactory<Program> factory)
    {
        _factory = factory;
        _factory.SeedDatabase();
        _host = new AchievementsTestHost(factory);
        using var db = _host.Db();
        Draw(db);
    }

    private async Task<string> WalkTheTrailAsync()
    {
        await _host.TurnOnAsync();
        await _host.ProcessEventsAsync();
        var hike = await _host.WalkAlongAsync(Stretch(0, 1), TrailIdentifier);
        await _host.ProcessEventsAsync();
        return hike;
    }

    private async Task AddStorsjoledenToDalsjoforsAsync(Action<Trail>? change = null)
    {
        using var db = _host.Db();
        var trail = await db.Trails.SingleAsync(t => t.Id == StorsjoledenId, TestContext.Current.CancellationToken);
        change?.Invoke(trail);
        var area = await db.CityAreas.Include(a => a.Trails).SingleAsync(a => a.Id == 1, TestContext.Current.CancellationToken);
        area.Trails.Should().NotBeNull();
        area.Trails.Add(trail);
        await db.SaveChangesAsync(TestContext.Current.CancellationToken);
    }

    private async Task<IReadOnlyList<NewAreaTrail>> UntoldAsync(DateTime? quietSince = null)
    {
        using var scope = _factory.Services.CreateScope();
        return await scope.ServiceProvider.GetRequiredService<INewTrailNoticeRepository>()
            .GetUntoldAsync(quietSince ?? DateTime.UtcNow, TestContext.Current.CancellationToken);
    }

    private async Task<bool> SaveNoticeAsync(int trailId, DateTime sentAt)
    {
        using var scope = _factory.Services.CreateScope();
        return await scope.ServiceProvider.GetRequiredService<INewTrailNoticeRepository>()
            .AddAsync(NaturElskarenId, [trailId], sentAt, TestContext.Current.CancellationToken);
    }

    private async Task<List<AchievementResponse>> BadgesAsync()
    {
        var body = await _host.Client().GetFromJsonAsync<AchievementsResponse>(AchievementsUrl, TestContext.Current.CancellationToken);
        body.Should().NotBeNull();
        return body.Achievements;
    }

    private async Task<AchievementResponse> DalsjoforsAsync()
    {
        return (await BadgesAsync()).Should().ContainSingle(b => b.Key == DalsjoforsBadge).Which;
    }

    [Fact]
    public async Task CompletingTheOnlyTrailInAnArea_UnlocksTheAreaAndTheFirstTrail()
    {
        // Act
        await WalkTheTrailAsync();

        // Assert
        (await _host.AchievementsOf(NaturElskarenId)).Select(a => a.Key).Should().Contain([DalsjoforsBadge, "trails.distinct.1"]);
        var area = (await DalsjoforsAsync()).Area;
        area.Should().NotBeNull();
        area.Name.Should().Be("Dalsjöfors");
        area.Trails.Should().ContainSingle().Which.Completed.Should().BeTrue();
    }

    [Fact]
    public async Task AnAreaThatGetsANewTrail_KeepsItsBadge_AndTellsWhatIsLeft()
    {
        // Arrange
        await WalkTheTrailAsync();

        // Act
        await AddStorsjoledenToDalsjoforsAsync();

        // Assert
        var badge = await DalsjoforsAsync();
        badge.UnlockedAt.Should().NotBeNull();
        badge.Area.Should().NotBeNull();
        badge.Area.Trails.Should().Contain(t => t.Name == "Storsjöleden" && !t.Completed);
        badge.Area.Trails.Should().Contain(t => t.Identifier == TrailIdentifier && t.Completed);
    }

    [Fact]
    public async Task ANewTrailInACompletedArea_IsUntold_UntilItsNoticeIsSaved()
    {
        // Arrange
        await WalkTheTrailAsync();
        var before = await UntoldAsync();

        // Act
        await AddStorsjoledenToDalsjoforsAsync();
        var untold = await UntoldAsync();
        var saved = await SaveNoticeAsync(StorsjoledenId, DateTime.UtcNow);
        var after = await UntoldAsync();

        // Assert
        before.Should().BeEmpty();
        var trail = untold.Should().ContainSingle().Which;
        (trail.UserId, trail.AreaName, trail.TrailId, trail.TrailName).Should().Be((NaturElskarenId, "Dalsjöfors", StorsjoledenId, "Storsjöleden"));
        saved.Should().BeTrue();
        after.Should().BeEmpty();
    }

    [Fact]
    public async Task ANewTrail_WaitsWhileTheUserHasJustBeenToldAboutAnother()
    {
        // Arrange
        await WalkTheTrailAsync();
        await AddStorsjoledenToDalsjoforsAsync();
        var told = DateTime.UtcNow;
        await SaveNoticeAsync(TrailId, told);

        // Act
        var sameDay = await UntoldAsync(quietSince: told.AddHours(-1));
        var nextDay = await UntoldAsync(quietSince: told.AddHours(1));

        // Assert
        sameDay.Should().BeEmpty();
        nextDay.Should().ContainSingle().Which.TrailId.Should().Be(StorsjoledenId);
    }

    [Fact]
    public async Task DeletingAllAchievementsData_RemovesTheNotices()
    {
        // Arrange
        await WalkTheTrailAsync();
        using var db = _host.Db();
        db.NewTrailNotices.Add(new NewTrailNotice { UserId = NaturElskarenId, TrailId = StorsjoledenId, SentAt = DateTime.UtcNow });
        await db.SaveChangesAsync(TestContext.Current.CancellationToken);

        // Act
        var response = await _host.Client().DeleteAsync(AchievementsUrl, TestContext.Current.CancellationToken);

        // Assert
        response.IsSuccessStatusCode.Should().BeTrue();
        (await db.NewTrailNotices.AnyAsync(TestContext.Current.CancellationToken)).Should().BeFalse();
    }

    [Theory]
    [InlineData(false, true)]
    [InlineData(true, false)]
    public async Task ANewTrailNobodyCanWalk_IsNotUntold(bool isPublished, bool hasLine)
    {
        // Arrange
        await WalkTheTrailAsync();

        // Act
        await AddStorsjoledenToDalsjoforsAsync(trail =>
        {
            trail.IsVerified = isPublished;
            trail.GeoPath = hasLine ? trail.GeoPath : null;
        });

        // Assert
        (await UntoldAsync()).Should().BeEmpty();
    }

    [Fact]
    public async Task WithAchievementsOff_ANewTrailIsNotUntold_AndNoNoticeIsSaved()
    {
        // Arrange
        await WalkTheTrailAsync();
        await AddStorsjoledenToDalsjoforsAsync();
        using var db = _host.Db();
        await db.UserAchievementSettings.ExecuteUpdateAsync(set => set.SetProperty(s => s.Enabled, false), TestContext.Current.CancellationToken);

        // Act
        var saved = await SaveNoticeAsync(StorsjoledenId, DateTime.UtcNow);

        // Assert
        (await UntoldAsync()).Should().BeEmpty();
        saved.Should().BeFalse();
        (await db.NewTrailNotices.AnyAsync(TestContext.Current.CancellationToken)).Should().BeFalse();
    }

    [Fact]
    public async Task AnAreaWithATrailLeft_IsLocked_WithItsProgress()
    {
        // Arrange
        await AddStorsjoledenToDalsjoforsAsync();

        // Act
        await WalkTheTrailAsync();

        // Assert
        var badge = await DalsjoforsAsync();
        badge.UnlockedAt.Should().BeNull();
        badge.Progress.Should().NotBeNull();
        badge.Progress.Current.Should().Be(1m);
        badge.Progress.Target.Should().Be(2m);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task ATrailNobodyCanWalk_IsNotAskedForInItsArea(bool isPublished)
    {
        // Arrange
        await AddStorsjoledenToDalsjoforsAsync(trail =>
        {
            trail.IsVerified = isPublished;
            trail.GeoPath = isPublished ? null : trail.GeoPath;
        });

        // Act
        await WalkTheTrailAsync();

        // Assert
        (await DalsjoforsAsync()).UnlockedAt.Should().NotBeNull();
    }

    [Fact]
    public async Task ALockedBadgeThereAreTooFewTrailsOrAreasFor_IsNotShown()
    {
        // Arrange
        await _host.TurnOnAsync();

        // Act
        var keys = (await BadgesAsync()).Select(b => b.Key).ToList();

        // Assert
        keys.Should().Contain([DalsjoforsBadge, "trails.distinct.1", "trails.regular.25"]);
        keys.Should().NotContain([ViskaforsBadge, "trails.distinct.100", "areas.visited.3"]);
    }

    [Fact]
    public async Task ALap_KeepsTheDayItWasWalked_WhenTheHikeIsDeleted()
    {
        // Arrange
        var hike = await WalkTheTrailAsync();
        using var db = _host.Db();
        var walked = await db.Hikes.Where(h => h.Identifier == hike).Select(h => h.Metrics!.LocalDate).SingleAsync(TestContext.Current.CancellationToken);

        // Act
        await _host.DeleteHikeAsync(hike);

        // Assert
        using var scope = _factory.Services.CreateScope();
        var facts = await scope.ServiceProvider.GetRequiredService<IUserAchievementRepository>()
            .GetFactsAsync(NaturElskarenId, [], TestContext.Current.CancellationToken);
        facts.CompletedTrails.Should().Equal(new CompletedTrailFact(TrailId, walked, true, 2.0m, Classification.Easy));
    }

    [Fact]
    public async Task ATrailWalkedInOneHike_FillsItsBox_AndNoOther()
    {
        // Act
        await WalkTheTrailAsync();

        // Assert
        var boxes = (await BadgesAsync()).Where(b => b.Key.StartsWith("oneshot.", StringComparison.Ordinal) && b.UnlockedAt is not null);
        var filled = boxes.Should().ContainSingle().Which;
        filled.Key.Should().Be("oneshot.easy.short");
        filled.BoxTrails.Should().Contain(t => t.Identifier == TrailIdentifier && t.Completed && t.LengthKm == 2.0m);
    }

    [Fact]
    public async Task ALapOfADeletedTrail_StillCountsForTheGrid_ButForNoTrail()
    {
        // Arrange
        await WalkTheTrailAsync();
        using (var db = _host.Db())
        {
            await db.CompletedTrails.ExecuteUpdateAsync(laps => laps.SetProperty(lap => lap.TrailId, (int?)null), TestContext.Current.CancellationToken);
        }

        // Act
        var badges = await BadgesAsync();

        // Assert
        badges.Single(b => b.Key == "oneshot.all").Progress.Should().BeEquivalentTo(new { Current = 1m });
        badges.Single(b => b.Key == "trails.distinct.3").Progress.Should().BeEquivalentTo(new { Current = 0m });
    }

    [Fact]
    public async Task ATrailWalkedInTwoHikes_FillsNoBox()
    {
        // Arrange
        await _host.TurnOnAsync();
        await _host.ProcessEventsAsync();

        // Act
        await _host.WalkAlongAsync(Stretch(0, 0.6), TrailIdentifier);
        await _host.ProcessEventsAsync();
        await _host.WalkAlongAsync(Stretch(0.4, 1), TrailIdentifier);
        await _host.ProcessEventsAsync();

        // Assert
        var unlocked = (await _host.AchievementsOf(NaturElskarenId)).Select(a => a.Key).ToList();
        unlocked.Should().Contain("trails.distinct.1");
        unlocked.Should().NotContain(key => key.StartsWith("oneshot."));
    }

    [Fact]
    public async Task ASavedWalk_IsUnsettledForItsWalker_UntilItIsCounted()
    {
        // Arrange
        await _host.TurnOnAsync();
        await _host.ProcessEventsAsync();
        using var scope = _factory.Services.CreateScope();
        var events = scope.ServiceProvider.GetRequiredService<IDomainEventRepository>();
        var key = DomainEventKeys.ForUser(NaturElskarenId);

        // Act
        await _host.WalkAlongAsync(Stretch(0, 1), TrailIdentifier);
        var saved = await events.HasUnsettledAsync(key, TestContext.Current.CancellationToken);
        await _host.ProcessEventsAsync();
        var counted = await events.HasUnsettledAsync(key, TestContext.Current.CancellationToken);

        // Assert
        saved.Should().BeTrue();
        counted.Should().BeFalse();
    }

    [Fact]
    public async Task AnAreaThatLosesItsLastTrailLeft_IsUnlockedByTheRecount()
    {
        // Arrange
        await AddStorsjoledenToDalsjoforsAsync();
        await WalkTheTrailAsync();
        using (var db = _host.Db())
        {
            await db.Trails.Where(t => t.Id == StorsjoledenId)
                .ExecuteUpdateAsync(set => set.SetProperty(t => t.IsVerified, false), TestContext.Current.CancellationToken);
        }

        // Act
        using var scope = _factory.Services.CreateScope();
        var enabled = await scope.ServiceProvider.GetRequiredService<IAchievementSettingsRepository>()
            .GetEnabledUserIdsAsync(TestContext.Current.CancellationToken);
        foreach (var userId in enabled)
        {
            await scope.ServiceProvider.GetRequiredService<IAchievementService>().RecountAsync(userId, TestContext.Current.CancellationToken);
        }

        // Assert
        enabled.Should().Equal(NaturElskarenId);
        var badge = await DalsjoforsAsync();
        badge.UnlockedAt.Should().NotBeNull();
        badge.Backdated.Should().BeTrue();
    }
}
