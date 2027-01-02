// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data.Entities;
using Infrastructure.Enums;
using IntegrationTests.AchievementsController;
using StigviddAPI;
using System.Net.Http.Json;
using WebDataContracts.ResponseModels.Friend;
using static IntegrationTests.AchievementsController.AchievementsTestHost;

namespace IntegrationTests.FriendsController;

// keep-comment: NaturElskaren reads, VandrarVennen is the friend whose title may show
public class FriendTitleTests : IClassFixture<StigViddWebApplicationFactory<Program>>
{
    private const string TitleKey = "distance.total.50";

    private readonly AchievementsTestHost _host;

    public FriendTitleTests(StigViddWebApplicationFactory<Program> factory)
    {
        factory.SeedDatabase();
        _host = new AchievementsTestHost(factory);
    }

    private async Task AddAsync(params object[] rows)
    {
        using var db = _host.Db();
        db.AddRange(rows);
        await db.SaveChangesAsync(TestContext.Current.CancellationToken);
    }

    private static FriendRequest Friendship()
    {
        return new FriendRequest { RequesterId = NaturElskarenId, ReceiverId = VandrarVennenId, Status = FriendRequestStatus.Accepted };
    }

    private static UserAchievementSettings Settings(int userId, bool shows = true, bool enabled = true, string? titleKey = TitleKey)
    {
        return new UserAchievementSettings { UserId = userId, Enabled = enabled, ShowTitleToFriends = shows, SelectedTitleKey = titleKey };
    }

    private async Task<FriendTitleResponse?> FriendsTitleAsync()
    {
        var friends = await _host.Client().GetFromJsonAsync<List<FriendResponse>>("/api/v1/friends", TestContext.Current.CancellationToken);
        friends.Should().NotBeNull();
        return friends.Should().ContainSingle(f => f.NickName == "VandrarVennen").Which.Title;
    }

    [Theory]
    [InlineData(true, true, TitleKey)]
    [InlineData(true, false, null)]
    [InlineData(false, true, null)]
    [InlineData(false, false, null)]
    public async Task AFriendsTitle_ShowsOnly_WhenBothHaveChosenToShowTheirs(bool readerShows, bool friendShows, string? expected)
    {
        // Arrange
        await AddAsync(Friendship(), Settings(NaturElskarenId, readerShows), Settings(VandrarVennenId, friendShows));

        // Act
        var title = await FriendsTitleAsync();

        // Assert
        (title?.TitleKey).Should().Be(expected);
    }

    [Theory]
    [InlineData(false, true)]
    [InlineData(true, false)]
    public async Task AFriendsTitle_IsHidden_WhileEitherHasAchievementsOff(bool readerEnabled, bool friendEnabled)
    {
        // Arrange
        await AddAsync(
            Friendship(),
            Settings(NaturElskarenId, enabled: readerEnabled),
            Settings(VandrarVennenId, enabled: friendEnabled));

        // Act and assert
        (await FriendsTitleAsync()).Should().BeNull();
    }

    [Fact]
    public async Task AReaderWithoutATitle_SeesTheFriendsTitle_AndTheFriendSeesNone()
    {
        // Arrange
        await AddAsync(Friendship(), Settings(NaturElskarenId, titleKey: null), Settings(VandrarVennenId));

        // Act
        var friendsTitle = await FriendsTitleAsync();
        var friendsView = await _host.Client(VandrarVennen)
            .GetFromJsonAsync<List<FriendResponse>>("/api/v1/friends", TestContext.Current.CancellationToken);

        // Assert
        friendsTitle.Should().NotBeNull();
        friendsView.Should().NotBeNull();
        friendsView.Should().ContainSingle(f => f.NickName == "NaturElskaren").Which.Title.Should().BeNull();
    }

    [Theory]
    [InlineData(false, true)]
    [InlineData(true, false)]
    public async Task ABannedFriendsTitle_IsHidden_UntilTheBanIsLifted(bool lifted, bool hidden)
    {
        // Arrange
        await AddAsync(
            Friendship(),
            Settings(NaturElskarenId),
            Settings(VandrarVennenId),
            new UserBan { UserId = VandrarVennenId, BannedBy = "admin", LiftedAt = lifted ? DateTime.UtcNow : null });

        // Act and assert
        (await FriendsTitleAsync() is null).Should().Be(hidden);
    }

    [Theory]
    [InlineData(1, true)]
    [InlineData(999_999, false)]
    public async Task AnAreaTitle_ComesWithTheAreasName_AndIsLeftOutWhenTheAreaIsGone(int areaId, bool shown)
    {
        // Arrange
        await AddAsync(Friendship(), Settings(NaturElskarenId), Settings(VandrarVennenId, titleKey: $"area.complete.{areaId}"));
        using var db = _host.Db();
        var areaName = db.CityAreas.Where(a => a.Id == areaId).Select(a => a.Name).SingleOrDefault();

        // Act
        var title = await FriendsTitleAsync();

        // Assert
        (title is not null).Should().Be(shown);
        (title?.AreaName).Should().Be(areaName);
    }
}
