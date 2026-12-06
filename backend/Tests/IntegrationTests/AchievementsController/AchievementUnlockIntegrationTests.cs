// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Core.DomainEvents;
using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using StigviddAPI;
using System.Net;
using System.Net.Http.Json;
using WebDataContracts.ResponseModels.Achievement;
using static IntegrationTests.AchievementsController.AchievementsTestHost;

namespace IntegrationTests.AchievementsController;

public class AchievementUnlockIntegrationTests : IClassFixture<StigViddWebApplicationFactory<Program>>
{
    private readonly StigViddWebApplicationFactory<Program> _factory;
    private readonly AchievementsTestHost _host;

    public AchievementUnlockIntegrationTests(StigViddWebApplicationFactory<Program> factory)
    {
        _factory = factory;
        _factory.SeedDatabase();
        _host = new AchievementsTestHost(factory);
    }

    // keep-comment: the total-km family alone, for tests about how badges are added rather than which
    private async Task<List<string>> TotalKmKeysOf(int userId)
    {
        return (await _host.AchievementsOf(userId)).Select(a => a.Key).Where(k => k.StartsWith("distance.total.", StringComparison.Ordinal)).ToList();
    }

    [Fact]
    public async Task TurningOn_WithEarlierHikes_UnlocksWhatTheyReachAsBackdated()
    {
        // Arrange
        await _host.WalkAsync(6);
        await _host.ProcessEventsAsync();

        // Act
        await _host.TurnOnAsync();
        await _host.ProcessEventsAsync();

        // Assert
        var unlocked = await _host.AchievementsOf(NaturElskarenId);
        unlocked.Select(a => a.Key).Should().BeEquivalentTo(
        [
            "distance.total.1", "distance.total.5",
            "distance.longest.1", "distance.longest.2", "distance.longest.3", "distance.longest.5",
            "hikes.count.1",
        ]);
        unlocked.Should().AllSatisfy(a =>
        {
            a.Backdated.Should().BeTrue();
            a.SeenAt.Should().BeNull();
            a.KmTotalAtUnlock.Should().BeInRange(6m, 6.1m);
        });
    }

    [Fact]
    public async Task SavingAHike_WhenOn_UnlocksWhatItReachesAsJustWalked()
    {
        // Arrange
        await _host.TurnOnAsync();
        await _host.ProcessEventsAsync();

        // Act
        await _host.WalkAsync(2);
        await _host.ProcessEventsAsync();

        // Assert
        var unlocked = await _host.AchievementsOf(NaturElskarenId);
        unlocked.Select(a => a.Key).Should().Contain("distance.total.1");
        unlocked.Should().AllSatisfy(a => a.Backdated.Should().BeFalse());
    }

    [Fact]
    public async Task AMorningHike_UnlocksTheSecretMorningBadge_ByTheWalkersClock()
    {
        // Arrange
        await _host.TurnOnAsync();
        await _host.ProcessEventsAsync();

        // Act
        await _host.WalkAsync(2, startHourUtc: 5);
        await _host.ProcessEventsAsync();

        // Assert
        (await _host.AchievementsOf(NaturElskarenId)).Select(a => a.Key).Should().Contain("time.morning.1");
    }

    [Fact]
    public async Task AHikeAtSevenLocalTime_IsNoLongerMorning_ThoughItIsSixUtc()
    {
        // Arrange
        await _host.TurnOnAsync();
        await _host.ProcessEventsAsync();

        // Act
        await _host.WalkAsync(2, startHourUtc: 6);
        await _host.ProcessEventsAsync();

        // Assert
        (await _host.AchievementsOf(NaturElskarenId)).Select(a => a.Key).Should().NotContain("time.morning.1");
    }

    [Fact]
    public async Task SavingAHike_WhenOff_UnlocksNothing()
    {
        // Act
        await _host.WalkAsync(6);
        await _host.ProcessEventsAsync();

        // Assert
        (await _host.AchievementsOf(NaturElskarenId)).Should().BeEmpty();
    }

    [Fact]
    public async Task SavingAHike_OnlyEverUnlocksForTheWalker()
    {
        // Arrange
        await _host.TurnOnAsync(VandrarVennen);

        // Act
        await _host.WalkAsync(6);
        await _host.ProcessEventsAsync();

        // Assert
        (await _host.AchievementsOf(VandrarVennenId)).Should().BeEmpty();
    }

    [Fact]
    public async Task HandlingTheSameHikeTwice_AddsEachBadgeOnce()
    {
        // Arrange
        await _host.TurnOnAsync();
        await _host.ProcessEventsAsync();
        var identifier = await _host.WalkAsync(2);
        var handler = _factory.Services.CreateScope().ServiceProvider.GetRequiredService<IDomainEventHandler<HikeSaved>>();

        // Act
        var first = await handler.HandleAsync(new HikeSaved(identifier, NaturElskarenId), TestContext.Current.CancellationToken);
        var second = await handler.HandleAsync(new HikeSaved(identifier, NaturElskarenId), TestContext.Current.CancellationToken);

        // Assert
        first.Success.Should().BeTrue();
        second.Success.Should().BeTrue();
        var keys = (await _host.AchievementsOf(NaturElskarenId)).Select(a => a.Key).ToList();
        keys.Should().OnlyHaveUniqueItems().And.Contain("distance.total.1");
    }

    [Fact]
    public async Task TwoHikesSavedBeforeTheHandlerRuns_GiveTheBadgesOfBoth()
    {
        // Arrange
        await _host.TurnOnAsync();
        await _host.ProcessEventsAsync();
        await _host.WalkAsync(3);
        await _host.WalkAsync(3);

        // Act
        await _host.ProcessEventsAsync();

        // Assert
        (await TotalKmKeysOf(NaturElskarenId)).Should().Equal("distance.total.1", "distance.total.5");
    }

    [Fact]
    public async Task ABadgeAddedByAnotherRunMeanwhile_IsKeptOnceAndTheRestStillSaved()
    {
        // Arrange
        var options = _factory.Services.GetRequiredService<DbContextOptions<StigViddDbContext>>();
        var racing = new RacingFactory(options, new CompeteOnFirstSave(async () =>
        {
            using var db = _host.Db();
            db.UserAchievements.Add(Badge("distance.total.1"));
            await db.SaveChangesAsync(TestContext.Current.CancellationToken);
        }));
        var repository = new UserAchievementRepository(racing, NullLogger<UserAchievementRepository>.Instance);

        // Act
        var result = await repository.AddUnlockedAsync(
            NaturElskarenId, [Badge("distance.total.1"), Badge("distance.total.5")], TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
        (await _host.AchievementsOf(NaturElskarenId)).Select(a => a.Key).Should().Equal("distance.total.1", "distance.total.5");
    }

    private static UserAchievement Badge(string key)
    {
        return new UserAchievement { UserId = NaturElskarenId, Key = key, UnlockedAt = DateTime.UtcNow, KmTotalAtUnlock = 5m };
    }

    private sealed class CompeteOnFirstSave(Func<Task> compete) : SaveChangesInterceptor
    {
        private bool _armed = true;

        public override async ValueTask<InterceptionResult<int>> SavingChangesAsync(
            DbContextEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default)
        {
            if (_armed)
            {
                _armed = false;
                await compete();
            }

            return result;
        }
    }

    private sealed class RacingFactory(DbContextOptions<StigViddDbContext> options, params IInterceptor[] interceptors) : IDbContextFactory<StigViddDbContext>
    {
        public StigViddDbContext CreateDbContext()
        {
            return new StigViddDbContext(new DbContextOptionsBuilder<StigViddDbContext>(options).AddInterceptors(interceptors).Options);
        }
    }

    [Fact]
    public async Task DeletingTheHikeThatGaveABadge_KeepsTheBadge()
    {
        // Arrange
        await _host.TurnOnAsync();
        var identifier = await _host.WalkAsync(2);
        await _host.ProcessEventsAsync();

        // Act
        await _host.DeleteHikeAsync(identifier);

        // Assert
        (await TotalKmKeysOf(NaturElskarenId)).Should().Equal("distance.total.1");
    }

    [Fact]
    public async Task AdminRecalculation_GivesWhatTheHandlerGave()
    {
        // Arrange
        await _host.TurnOnAsync();
        await _host.WalkAsync(6);
        await _host.ProcessEventsAsync();
        var byHandler = (await _host.AchievementsOf(NaturElskarenId)).Select(a => a.Key).ToList();
        using (var db = _host.Db())
        {
            await db.UserAchievements.Where(a => a.UserId == NaturElskarenId).ExecuteDeleteAsync(TestContext.Current.CancellationToken);
        }

        // Act
        var response = await _host.AdminClient().PostAsync($"/api/v1/admin/users/{NaturElskarenIdentifier}/achievements/recalculate", null, TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var body = await response.Content.ReadFromJsonAsync<AdminUserAchievementsResponse>(TestContext.Current.CancellationToken);
        body.Should().NotBeNull();
        body.Enabled.Should().BeTrue();
        byHandler.Should().NotBeEmpty();
        body.Achievements.Select(a => a.Key).Should().BeEquivalentTo(byHandler);
        (await _host.AchievementsOf(NaturElskarenId)).Select(a => a.Key).Should().BeEquivalentTo(byHandler);
    }

    [Fact]
    public async Task AdminView_ShowsTheUsersBadges()
    {
        // Arrange
        await _host.TurnOnAsync();
        await _host.ProcessEventsAsync();
        await _host.WalkAsync(2);
        await _host.ProcessEventsAsync();

        // Act
        var body = await _host.AdminClient().GetFromJsonAsync<AdminUserAchievementsResponse>(
            $"/api/v1/admin/users/{NaturElskarenIdentifier}/achievements", TestContext.Current.CancellationToken);

        // Assert
        body.Should().NotBeNull();
        body.Achievements.Select(a => a.Key).Should().BeEquivalentTo((await _host.AchievementsOf(NaturElskarenId)).Select(a => a.Key));
        var badge = body.Achievements.Should().ContainSingle(a => a.Key == "distance.total.1").Which;
        badge.Backdated.Should().BeFalse();
    }

    [Fact]
    public async Task AdminView_ForAnUnknownUser_IsNotFound()
    {
        // Act
        var response = await _host.AdminClient().GetAsync("/api/v1/admin/users/nobody/achievements", TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
    }
}
