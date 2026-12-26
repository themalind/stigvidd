// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Microsoft.EntityFrameworkCore;
using StigviddAPI;
using System.Net;
using System.Net.Http.Json;
using WebDataContracts.RequestModels.Achievement;
using WebDataContracts.ResponseModels.Achievement;
using static IntegrationTests.AchievementsController.AchievementsTestHost;

namespace IntegrationTests.AchievementsController;

public class AchievementSettingsIntegrationTests : IClassFixture<StigViddWebApplicationFactory<Program>>
{
    // keep-comment: seed hikes 1 and 2 are NaturElskaren's and share one path; hike 3 is VandrarVennen's, shared with her
    private const int FirstOwnHikeId = 1;
    private const int SamePathHikeId = 2;
    private const int SharedWithHerHikeId = 3;

    private readonly StigViddWebApplicationFactory<Program> _factory;
    private readonly AchievementsTestHost _host;

    public AchievementSettingsIntegrationTests(StigViddWebApplicationFactory<Program> factory)
    {
        _factory = factory;
        _factory.SeedDatabase();
        _host = new AchievementsTestHost(factory);
    }

    private async Task<AchievementSettingsResponse> PutAsync(bool enabled, string subject = NaturElskaren)
    {
        var response = await _host.Client(subject).PutAsJsonAsync(
            SettingsUrl, new UpdateAchievementSettingsRequest { Enabled = enabled }, TestContext.Current.CancellationToken);
        response.StatusCode.Should().Be(HttpStatusCode.OK);

        var settings = await response.Content.ReadFromJsonAsync<AchievementSettingsResponse>(TestContext.Current.CancellationToken);
        settings.Should().NotBeNull();
        return settings;
    }

    [Fact]
    public async Task GetSettings_WhenNeverTurnedOn_IsOff()
    {
        // Act
        var settings = await _host.Client().GetFromJsonAsync<AchievementSettingsResponse>(SettingsUrl, TestContext.Current.CancellationToken);

        // Assert
        settings.Should().NotBeNull();
        settings.Enabled.Should().BeFalse();
    }

    [Fact]
    public async Task GetSettings_WithoutAToken_IsUnauthorized()
    {
        // Act
        var response = await _factory.CreateClient().GetAsync(SettingsUrl, TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.Unauthorized);
    }

    private async Task GivePathAsync(params int[] hikeIds)
    {
        using var db = _host.Db();
        foreach (var hike in await db.Hikes.Where(h => hikeIds.Contains(h.Id)).ToListAsync(TestContext.Current.CancellationToken))
        {
            hike.GeoPath = Utilities.GeoPath((12.94, 57.70), (12.94, 57.709));
        }

        await db.SaveChangesAsync(TestContext.Current.CancellationToken);
    }

    [Fact]
    public async Task TurnOn_CountsTheOwnOldHikesByTheRulesForNewOnes()
    {
        // Arrange
        await GivePathAsync(FirstOwnHikeId, SamePathHikeId);

        // Act
        var settings = await PutAsync(true);

        // Assert
        settings.Enabled.Should().BeTrue();
        using var db = _host.Db();
        var metrics = await db.HikeMetrics.ToDictionaryAsync(m => m.HikeId, TestContext.Current.CancellationToken);
        metrics.Should().ContainKey(FirstOwnHikeId);
        metrics[FirstOwnHikeId].CountedKm.Should().BeGreaterThan(0m);
        metrics[FirstOwnHikeId].StartedAt.Should().BeNull();
        metrics.Should().ContainKey(SamePathHikeId);
        metrics[SamePathHikeId].CountedKm.Should().Be(0m);
    }

    [Fact]
    public async Task TurnOn_WithOldHikesWithoutAPath_CountsThemAsZero()
    {
        // Act: the seed hikes have empty paths, as old rows can
        await PutAsync(true);

        // Assert
        using var db = _host.Db();
        var counted = await db.HikeMetrics.Where(m => m.HikeId == FirstOwnHikeId || m.HikeId == SamePathHikeId)
            .Select(m => m.CountedKm)
            .ToListAsync(TestContext.Current.CancellationToken);
        counted.Should().Equal(0m, 0m);
    }

    [Fact]
    public async Task TurnOn_NeverCountsAHikeSharedWithTheUser()
    {
        // Act
        await PutAsync(true);

        // Assert
        using var db = _host.Db();
        (await db.HikeMetrics.AnyAsync(m => m.HikeId == SharedWithHerHikeId, TestContext.Current.CancellationToken)).Should().BeFalse();
    }

    [Fact]
    public async Task TurnOff_KeepsEverything_AndTurningOnAgainCountsNothingTwice()
    {
        // Arrange
        await PutAsync(true);
        int rowsAfterFirstTurnOn;
        using (var db = _host.Db())
        {
            rowsAfterFirstTurnOn = await db.HikeMetrics.CountAsync(TestContext.Current.CancellationToken);
        }

        // Act
        var off = await PutAsync(false);
        var on = await PutAsync(true);

        // Assert
        off.Enabled.Should().BeFalse();
        on.Enabled.Should().BeTrue();
        using var after = _host.Db();
        (await after.HikeMetrics.CountAsync(TestContext.Current.CancellationToken)).Should().Be(rowsAfterFirstTurnOn);
    }

    [Fact]
    public async Task ShowSecret_SentAlone_NeverTurnsAchievementsOn()
    {
        // Arrange
        await PutAsync(true);
        await PutAsync(false);

        // Act
        var response = await _host.Client().PutAsJsonAsync(SettingsUrl, new { showSecret = true }, TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var settings = await response.Content.ReadFromJsonAsync<AchievementSettingsResponse>(TestContext.Current.CancellationToken);
        settings.Should().NotBeNull();
        settings.Enabled.Should().BeFalse();
        settings.ShowSecret.Should().BeTrue();
    }

    [Fact]
    public async Task TurnOff_KeepsTheSettingsRow()
    {
        // Arrange
        await PutAsync(true);

        // Act
        await PutAsync(false);

        // Assert
        using var db = _host.Db();
        var settings = await db.UserAchievementSettings.SingleAsync(s => s.UserId == NaturElskarenId, TestContext.Current.CancellationToken);
        settings.Enabled.Should().BeFalse();
    }

    [Fact]
    public async Task DeleteAll_RemovesOnlyTheCallersAchievementsData_AndKeepsTheirHikes()
    {
        // Arrange
        await PutAsync(true);
        await PutAsync(true, VandrarVennen);

        // Act
        var response = await _host.Client().DeleteAsync(AchievementsUrl, TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.NoContent);
        using var db = _host.Db();
        var ctoken = TestContext.Current.CancellationToken;
        (await db.UserAchievementSettings.AnyAsync(s => s.UserId == NaturElskarenId, ctoken)).Should().BeFalse();
        (await db.UserAchievementSettings.AnyAsync(s => s.UserId == VandrarVennenId, ctoken)).Should().BeTrue();
        (await db.HikeMetrics.AnyAsync(m => m.HikeId == FirstOwnHikeId, ctoken)).Should().BeTrue();
        (await db.Hikes.AnyAsync(h => h.Id == FirstOwnHikeId, ctoken)).Should().BeTrue();

        var settings = await _host.Client().GetFromJsonAsync<AchievementSettingsResponse>(SettingsUrl, ctoken);
        settings.Should().NotBeNull();
        settings.Enabled.Should().BeFalse();
    }

    [Fact]
    public async Task ShowSecret_SentAloneAfterDeleteAll_StoresNothing()
    {
        // Arrange
        await PutAsync(true);
        await _host.Client().DeleteAsync(AchievementsUrl, TestContext.Current.CancellationToken);

        // Act
        var response = await _host.Client().PutAsJsonAsync(SettingsUrl, new { showSecret = true }, TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.OK);
        using var db = _host.Db();
        (await db.UserAchievementSettings.AnyAsync(s => s.UserId == NaturElskarenId, TestContext.Current.CancellationToken)).Should().BeFalse();
    }

    [Fact]
    public async Task AccountDeletionStep_RemovesOnlyThatUsersAchievementsData()
    {
        // Arrange: the database's cascade would hide a missing step, so the step runs on its own
        await PutAsync(true);
        await PutAsync(true, VandrarVennen);

        // Act
        using (var db = _host.Db())
        {
            await new AchievementAccountDeletionStep().RunAsync(db, VandrarVennenId, TestContext.Current.CancellationToken);
        }

        // Assert
        using var after = _host.Db();
        var ctoken = TestContext.Current.CancellationToken;
        (await after.UserAchievementSettings.AnyAsync(s => s.UserId == VandrarVennenId, ctoken)).Should().BeFalse();
        (await after.UserAchievementSettings.AnyAsync(s => s.UserId == NaturElskarenId, ctoken)).Should().BeTrue();
    }

    [Fact]
    public async Task DeleteUser_RemovesTheirAchievementsData()
    {
        // Arrange
        await PutAsync(true, VandrarVennen);

        // Act
        var response = await _host.Client(VandrarVennen).DeleteAsync("/api/v1/users/delete", TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.NoContent);
        using var db = _host.Db();
        (await db.UserAchievementSettings.AnyAsync(s => s.UserId == VandrarVennenId, TestContext.Current.CancellationToken)).Should().BeFalse();
    }
}
