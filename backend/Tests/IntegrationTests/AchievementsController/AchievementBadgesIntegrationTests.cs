// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Microsoft.EntityFrameworkCore;
using StigviddAPI;
using System.Net;
using System.Net.Http.Json;
using System.Text;
using WebDataContracts.RequestModels.Achievement;
using WebDataContracts.ResponseModels.Achievement;
using static IntegrationTests.AchievementsController.AchievementsTestHost;

namespace IntegrationTests.AchievementsController;

public class AchievementBadgesIntegrationTests : IClassFixture<StigViddWebApplicationFactory<Program>>
{
    private const string UnseenUrl = "/api/v1/achievements/unseen";
    private const string SeenUrl = "/api/v1/achievements/seen";

    private readonly StigViddWebApplicationFactory<Program> _factory;
    private readonly AchievementsTestHost _host;

    public AchievementBadgesIntegrationTests(StigViddWebApplicationFactory<Program> factory)
    {
        _factory = factory;
        _factory.SeedDatabase();
        _host = new AchievementsTestHost(factory);
    }

    private async Task<AchievementsResponse> GetAsync(string url, string subject = NaturElskaren)
    {
        var body = await _host.Client(subject).GetFromJsonAsync<AchievementsResponse>(url, TestContext.Current.CancellationToken);
        body.Should().NotBeNull();
        return body;
    }

    private static AchievementResponse Badge(AchievementsResponse body, string key)
    {
        return body.Achievements.Should().ContainSingle(a => a.Key == key).Which;
    }

    private async Task MarkSeenAsync(params string[] keys)
    {
        var response = await _host.Client().PostAsJsonAsync(SeenUrl, new MarkAchievementsSeenRequest { Keys = [.. keys] }, TestContext.Current.CancellationToken);
        response.StatusCode.Should().Be(HttpStatusCode.NoContent);
    }

    [Fact]
    public async Task List_WhenOff_IsEmpty()
    {
        // Arrange
        await _host.WalkAsync(6);

        // Act
        var body = await GetAsync(AchievementsUrl);

        // Assert
        body.Achievements.Should().BeEmpty();
    }

    [Fact]
    public async Task List_ShowsTheWholeCatalog_UnlockedWithTheirTime_LockedWithProgress()
    {
        // Arrange
        await _host.TurnOnAsync();
        await _host.ProcessEventsAsync();
        await _host.WalkAsync(6);
        await _host.ProcessEventsAsync();

        // Act
        var body = await GetAsync(AchievementsUrl);

        // Assert
        body.Achievements.Select(a => a.Key).Should().Contain(["distance.total.1", "distance.total.2000", "holiday.christmas"]);
        var unlocked = Badge(body, "distance.total.5");
        unlocked.UnlockedAt.Should().NotBeNull();
        unlocked.KmTotalAtUnlock.Should().BeInRange(6m, 6.1m);
        unlocked.Progress.Should().BeNull();
        unlocked.IconKey.Should().Be("distance-total");

        var locked = Badge(body, "distance.total.10");
        locked.UnlockedAt.Should().BeNull();
        locked.Progress.Should().NotBeNull();
        locked.Progress.Current.Should().BeInRange(6m, 6.1m);
        locked.Progress.Target.Should().Be(10m);

        body.TotalKm.Should().BeInRange(6m, 6.1m);
        body.KmPerMonth.Should().ContainSingle().Which.Km.Should().Be(body.TotalKm);
        unlocked.TargetKm.Should().Be(5m);
        Badge(body, "distance.journey").TargetKm.Should().Be(2863m);
        Badge(body, "hikes.count.1").TargetKm.Should().BeNull();
    }

    [Fact]
    public async Task TheSeasonsAndWeeksBadges_TellWhichSeasonAndWeekAWalkCountedIn()
    {
        // Arrange
        await _host.TurnOnAsync();
        var hike = await _host.WalkAsync(2);
        await _host.ProcessEventsAsync();

        // Act
        var json = await _host.Client().GetStringAsync(AchievementsUrl, TestContext.Current.CancellationToken);

        // Assert
        using var db = _host.Db();
        var day = await db.Hikes.Where(h => h.Identifier == hike).Select(h => h.Metrics!.LocalDate).SingleAsync(TestContext.Current.CancellationToken);
        var monday = day.AddDays(-(((int)day.DayOfWeek + 6) % 7));
        var season = day.Month switch { 12 or 1 or 2 => "Winter", <= 5 => "Spring", <= 8 => "Summer", _ => "Autumn" };
        // keep-comment: read as text, since the app matches the season by its name
        json.Should().Contain($"\"seasons\":[\"{season}\"]");
        json.Should().Contain($"\"latestWeek\":\"{monday:yyyy-MM-dd}\"");
    }

    [Fact]
    public async Task ALockedSecretBadge_HasNoProgress()
    {
        // Arrange
        await _host.TurnOnAsync();
        await _host.WalkAsync(2);
        await _host.ProcessEventsAsync();

        // Act
        var hidden = Badge(await GetAsync(AchievementsUrl), "time.morning.1");

        // Assert
        hidden.Secret.Should().BeTrue();
        hidden.UnlockedAt.Should().BeNull();
        hidden.Progress.Should().BeNull();
    }

    [Fact]
    public async Task AnUnlockedSecretBadge_IsShownAsUnlocked()
    {
        // Arrange
        await _host.TurnOnAsync();
        await _host.ProcessEventsAsync();
        await _host.WalkAsync(2, startHourUtc: 5);
        await _host.ProcessEventsAsync();

        // Act
        var badge = Badge(await GetAsync(AchievementsUrl), "time.morning.1");

        // Assert
        badge.Secret.Should().BeTrue();
        badge.UnlockedAt.Should().NotBeNull();
    }

    [Fact]
    public async Task Unseen_GivesTheNewBadges_UntilTheyAreMarkedSeen()
    {
        // Arrange
        await _host.TurnOnAsync();
        await _host.ProcessEventsAsync();
        await _host.WalkAsync(2);
        await _host.ProcessEventsAsync();
        var unseen = (await GetAsync(UnseenUrl)).Achievements.Select(a => a.Key).ToList();

        // Act
        await MarkSeenAsync([.. unseen]);

        // Assert
        unseen.Should().Contain("distance.total.1");
        (await GetAsync(UnseenUrl)).Achievements.Should().BeEmpty();
        (await _host.AchievementsOf(NaturElskarenId)).Should().AllSatisfy(a => a.SeenAt.Should().NotBeNull());
    }

    [Fact]
    public async Task MarkingSeenAgain_KeepsTheFirstTime()
    {
        // Arrange
        await _host.TurnOnAsync();
        await _host.ProcessEventsAsync();
        await _host.WalkAsync(2);
        await _host.ProcessEventsAsync();
        await MarkSeenAsync("distance.total.1");
        var first = (await _host.AchievementsOf(NaturElskarenId)).Single(a => a.Key == "distance.total.1").SeenAt;

        // Act
        await MarkSeenAsync("distance.total.1", "no.such.badge");

        // Assert
        first.Should().NotBeNull();
        (await _host.AchievementsOf(NaturElskarenId)).Single(a => a.Key == "distance.total.1").SeenAt.Should().Be(first);
    }

    [Fact]
    public async Task Unseen_PutsAnEarlierBackdatedBadgeFirst()
    {
        // Arrange
        await _host.WalkAsync(2);
        await _host.ProcessEventsAsync();
        await _host.TurnOnAsync();
        await _host.ProcessEventsAsync();
        await _host.WalkAsync(4);
        await _host.ProcessEventsAsync();

        // Act
        var unseen = (await GetAsync(UnseenUrl)).Achievements;

        // Assert
        unseen.Should().Contain(a => a.Key == "distance.total.1" && a.Backdated);
        unseen.Should().Contain(a => a.Key == "distance.total.5" && !a.Backdated);
        unseen.Select(a => a.UnlockedAt).Should().BeInAscendingOrder();
    }

    [Fact]
    public async Task NobodyReadsOrMarksAnotherUsersBadges()
    {
        // Arrange
        await _host.TurnOnAsync();
        await _host.TurnOnAsync(VandrarVennen);
        await _host.ProcessEventsAsync();
        await _host.WalkAsync(6);
        await _host.ProcessEventsAsync();

        // Act
        var theirs = await GetAsync(AchievementsUrl, VandrarVennen);
        var theirUnseen = await GetAsync(UnseenUrl, VandrarVennen);
        var marked = await _host.Client(VandrarVennen).PostAsJsonAsync(
            SeenUrl, new MarkAchievementsSeenRequest { Keys = ["distance.total.1", "distance.total.5"] }, TestContext.Current.CancellationToken);

        // Assert
        theirs.Achievements.Should().AllSatisfy(a => a.UnlockedAt.Should().BeNull());
        theirUnseen.Achievements.Should().BeEmpty();
        marked.StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await _host.AchievementsOf(NaturElskarenId)).Should().AllSatisfy(a => a.SeenAt.Should().BeNull());
    }

    [Theory]
    [InlineData(AchievementsUrl)]
    [InlineData(UnseenUrl)]
    public async Task Reading_WithoutAToken_IsUnauthorized(string url)
    {
        // Act
        var response = await _factory.CreateClient().GetAsync(url, TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    [Theory]
    [InlineData("{\"keys\":[]}")]
    [InlineData("{\"keys\":null}")]
    [InlineData("{\"keys\":[null]}")]
    [InlineData("{}")]
    public async Task MarkSeen_WithoutKeys_IsABadRequest(string body)
    {
        // Act
        var response = await _host.Client().PostAsync(
            SeenUrl, new StringContent(body, Encoding.UTF8, "application/json"), TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
    }

    [Fact]
    public async Task SavingTheSettingsWhileOn_DoesNotTurnOnAgain()
    {
        // Arrange
        await _host.TurnOnAsync();

        // Act
        await _host.TurnOnAsync();

        // Assert
        using var db = _host.Db();
        (await db.DomainEvents.CountAsync(e => e.EventType == "achievements.enabled", TestContext.Current.CancellationToken)).Should().Be(1);
    }
}
