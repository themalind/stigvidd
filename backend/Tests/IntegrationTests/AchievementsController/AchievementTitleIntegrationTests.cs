// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data.Entities;
using StigviddAPI;
using System.Net;
using System.Net.Http.Json;
using WebDataContracts.RequestModels.Achievement;
using WebDataContracts.ResponseModels.Achievement;
using static IntegrationTests.AchievementsController.AchievementsTestHost;

namespace IntegrationTests.AchievementsController;

public class AchievementTitleIntegrationTests : IClassFixture<StigViddWebApplicationFactory<Program>>
{
    private const string TitleUrl = AchievementsUrl + "/title";
    private const string VisibilityUrl = TitleUrl + "/visibility";

    private readonly AchievementsTestHost _host;

    public AchievementTitleIntegrationTests(StigViddWebApplicationFactory<Program> factory)
    {
        factory.SeedDatabase();
        _host = new AchievementsTestHost(factory);
    }

    private Task<HttpResponseMessage> ChooseAsync(string? titleKey)
    {
        return _host.Client().PutAsJsonAsync(
            TitleUrl, new ChooseAchievementTitleRequest { TitleKey = titleKey }, TestContext.Current.CancellationToken);
    }

    private Task<HttpResponseMessage> ShowToFriendsAsync(bool show)
    {
        return _host.Client().PutAsJsonAsync(
            VisibilityUrl, new ShowAchievementTitleRequest { ShowTitleToFriends = show }, TestContext.Current.CancellationToken);
    }

    private async Task<AchievementSettingsResponse> SettingsAsync()
    {
        var settings = await _host.Client().GetFromJsonAsync<AchievementSettingsResponse>(SettingsUrl, TestContext.Current.CancellationToken);
        settings.Should().NotBeNull();
        return settings;
    }

    private async Task<string?> TitleAsync()
    {
        return (await SettingsAsync()).SelectedTitleKey;
    }

    private async Task<bool> ShownToFriendsAsync()
    {
        return (await SettingsAsync()).ShowTitleToFriends;
    }

    private async Task GiveBadgesAsync(int userId, params string[] keys)
    {
        using var db = _host.Db();
        db.UserAchievements.AddRange(keys.Select(key => new UserAchievement { UserId = userId, Key = key, UnlockedAt = DateTime.UtcNow }));
        await db.SaveChangesAsync(TestContext.Current.CancellationToken);
    }

    private async Task HikeAsync(int km)
    {
        await _host.WalkAsync(km);
        await _host.ProcessEventsAsync();
    }

    [Fact]
    public async Task TheFirstTitle_IsChosenByItself_AndALaterOneDoesNotReplaceIt()
    {
        // Arrange
        await _host.TurnOnAsync();

        // Act
        await HikeAsync(2);
        var first = await TitleAsync();
        await HikeAsync(50);

        // Assert
        first.Should().Be("distance.total.1");
        (await _host.AchievementsOf(NaturElskarenId)).Select(a => a.Key).Should().Contain("distance.total.50");
        (await TitleAsync()).Should().Be("distance.total.1");
    }

    [Fact]
    public async Task ChoosingNoTitle_StaysChosen_WhenANewTitleComes()
    {
        // Arrange
        await _host.TurnOnAsync();
        await HikeAsync(2);

        // Act
        var response = await ChooseAsync(null);
        await HikeAsync(50);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.OK);
        (await TitleAsync()).Should().BeNull();
    }

    [Fact]
    public async Task AnUnlockedTitle_CanBeChosen_AndIsInTheAnswer()
    {
        // Arrange
        await _host.TurnOnAsync();
        await GiveBadgesAsync(NaturElskarenId, "distance.total.1", "oneshot.medium.extreme");

        // Act
        var response = await ChooseAsync("oneshot.extreme");

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var settings = await response.Content.ReadFromJsonAsync<AchievementSettingsResponse>(TestContext.Current.CancellationToken);
        settings.Should().NotBeNull();
        settings.SelectedTitleKey.Should().Be("oneshot.extreme");
        (await TitleAsync()).Should().Be("oneshot.extreme");
    }

    [Fact]
    public async Task ShowingTheTitleToFriends_IsOffAtFirst_AndNeitherItNorTheTitleChangesTheOther()
    {
        // Arrange
        await _host.TurnOnAsync();
        await GiveBadgesAsync(NaturElskarenId, "distance.total.1", "time.night");
        await ChooseAsync("time.night");

        // Act
        var atFirst = await ShownToFriendsAsync();
        var on = await ShowToFriendsAsync(true);
        var titleAfterOn = await TitleAsync();
        await ChooseAsync("distance.total.1");
        var afterTitle = await ShownToFriendsAsync();
        await ShowToFriendsAsync(false);

        // Assert
        atFirst.Should().BeFalse();
        on.StatusCode.Should().Be(HttpStatusCode.OK);
        titleAfterOn.Should().Be("time.night");
        afterTitle.Should().BeTrue();
        (await ShownToFriendsAsync()).Should().BeFalse();
    }

    [Theory]
    [InlineData("time.night")]
    [InlineData("distance.total.5")]
    public async Task ATitleTheUserDoesNotHave_IsNotFound_AndTheOldOneStays(string titleKey)
    {
        // Arrange: another user has the night title, and the user has a badge that gives none
        await _host.TurnOnAsync();
        await GiveBadgesAsync(NaturElskarenId, "distance.total.1", "distance.total.5");
        await GiveBadgesAsync(VandrarVennenId, "time.night");
        await ChooseAsync("distance.total.1");

        // Act
        var response = await ChooseAsync(titleKey);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.NotFound);
        (await TitleAsync()).Should().Be("distance.total.1");
    }

    [Fact]
    public async Task WhileAchievementsAreOff_ChoosingATitleOrShowingIt_IsRefused()
    {
        // Arrange
        await _host.TurnOnAsync();
        await GiveBadgesAsync(NaturElskarenId, "distance.total.1");
        var off = await _host.Client().PutAsJsonAsync(
            SettingsUrl, new UpdateAchievementSettingsRequest { Enabled = false }, TestContext.Current.CancellationToken);

        // Act
        var response = await ChooseAsync("distance.total.1");
        var show = await ShowToFriendsAsync(true);

        // Assert
        off.StatusCode.Should().Be(HttpStatusCode.OK);
        response.StatusCode.Should().Be(HttpStatusCode.Conflict);
        show.StatusCode.Should().Be(HttpStatusCode.Conflict);
        (await TitleAsync()).Should().BeNull();
        (await ShownToFriendsAsync()).Should().BeFalse();
    }

    [Fact]
    public async Task ARequestWithoutTheTitleField_IsRefused_AndTheTitleStays()
    {
        // Arrange
        await _host.TurnOnAsync();
        await GiveBadgesAsync(NaturElskarenId, "distance.total.1");
        await ChooseAsync("distance.total.1");

        // Act
        var response = await _host.Client().PutAsJsonAsync(TitleUrl, new { }, TestContext.Current.CancellationToken);

        // Assert
        response.StatusCode.Should().Be(HttpStatusCode.BadRequest);
        (await TitleAsync()).Should().Be("distance.total.1");
    }
}
