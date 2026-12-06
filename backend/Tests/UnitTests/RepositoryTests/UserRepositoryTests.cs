// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data.Entities;
using Infrastructure.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;

namespace UnitTests.RepositoryTests;

public class UserRepositoryTests : TestBase
{
    private const string NaturElskarenIdentifier = "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d"; // wishlist only
    private const string VandrarVennenIdentifier = "b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e"; // favorites only
    private const string ExistingSubjectId = "firebase-uid-12345";
    private const string TivedenIdentifier = "11a1b2c3-d4e5-4f6a-7b8c-9d0e1f2a3b4c";
    private const string NassehultIdentifier = "77a7b8c9-d0e1-4f2a-3b4c-5d6e7f8a9b0c";

    private UserRepository BuildRepo()
    {
        return new(CreateSeededFactory(), NullLogger<UserRepository>.Instance);
    }

    [Fact]
    public async Task GetUserBySubjectId_WhenFound_ReturnsSuccess()
    {
        // Arrange
        var repo = BuildRepo();

        // Act
        var result = await repo.GetUserBySubjectAsync(ExistingSubjectId, u => u.Identifier, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
        result.Value.Should().NotBeNull();
    }

    [Fact]
    public async Task GetUserBySubjectId_WhenNotFound_ReturnsNotFound()
    {
        // Arrange
        var repo = BuildRepo();

        // Act
        var result = await repo.GetUserBySubjectAsync("no-such-uid", u => u.Identifier, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeFalse();
        result.Status.Should().Be(RepositoryResultStatus.NotFound);
    }

    [Fact]
    public async Task BanUser_HandsTheOrganizersUpcomingEventsOver()
    {
        // Arrange
        const int banned = 1;
        var factory = CreateSeededFactory(db =>
        {
            var withCoHost = EventRepositoryTests.NewEvent(1, organizerId: banned);
            withCoHost.Participants.Add(new EventParticipant { UserId = 2, Role = EventParticipantRole.CoHost });
            withCoHost.ParticipantCount = 2;
            var alone = EventRepositoryTests.NewEvent(2, organizerId: banned);
            alone.Participants.Add(new EventParticipant { UserId = 3 });
            alone.ParticipantCount = 2;
            var past = EventRepositoryTests.NewEvent(3, organizerId: banned, startsInDays: -5);
            db.Events.AddRange(withCoHost, alone, past);
        });
        var repo = new UserRepository(factory, NullLogger<UserRepository>.Instance);

        // Act
        var result = await repo.BanUserAsync(NaturElskarenIdentifier, "moderator", "spam", TestContext.Current.CancellationToken);

        // Assert
        result.Value.Should().NotBeNull();
        result.Value.Select(o => (o.EventIdentifier, o.NewOrganizerUserId, o.CancelNotifyUserIds.SingleOrDefault())).Should().BeEquivalentTo(new[]
        {
            ("event-1", (int?)2, 0),
            ("event-2", (int?)null, 3),
        });
        await using var context = await factory.CreateDbContextAsync(TestContext.Current.CancellationToken);
        var organizers = await context.EventParticipants
            .Where(p => p.Role == EventParticipantRole.Organizer)
            .ToDictionaryAsync(p => p.EventId, p => p.UserId, TestContext.Current.CancellationToken);
        organizers.Should().BeEquivalentTo(new Dictionary<int, int> { [1] = 2, [3] = banned });
        var statuses = await context.Events.ToDictionaryAsync(e => e.Id, e => e.Status, TestContext.Current.CancellationToken);
        statuses[2].Should().Be(EventStatus.Cancelled);
    }

    [Fact]
    public async Task UnbanUser_LiftsTheBanAndKeepsItInTheHistory()
    {
        // Arrange
        var repo = BuildRepo();
        await repo.BanUserAsync(NaturElskarenIdentifier, "moderator", "spam", TestContext.Current.CancellationToken);

        // Act
        var result = await repo.UnbanUserAsync(NaturElskarenIdentifier, "second-moderator", TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
        var bans = await repo.GetUserByIdentifierAsync(
            NaturElskarenIdentifier, u => u.Bans.ToList(), TestContext.Current.CancellationToken);
        bans.Value.Should().NotBeNull();
        var ban = bans.Value.Should().ContainSingle().Subject;
        ban.BannedBy.Should().Be("moderator");
        ban.Reason.Should().Be("spam");
        ban.LiftedAt.Should().NotBeNull();
        ban.LiftedBy.Should().Be("second-moderator");
    }

    [Fact]
    public async Task UnbanUser_WhenNotBanned_ReturnsConflictAndWritesNothing()
    {
        // Arrange
        var repo = BuildRepo();

        // Act
        var result = await repo.UnbanUserAsync(NaturElskarenIdentifier, "moderator", TestContext.Current.CancellationToken);

        // Assert
        result.Status.Should().Be(RepositoryResultStatus.Conflict);
        var bans = await repo.GetUserByIdentifierAsync(
            NaturElskarenIdentifier, u => u.Bans.ToList(), TestContext.Current.CancellationToken);
        bans.Value.Should().NotBeNull();
        bans.Value.Should().BeEmpty();
    }

    [Fact]
    public async Task UnbanUser_WhenTheBanIsAlreadyLifted_ReturnsConflictAndKeepsTheFirstLift()
    {
        // Arrange
        var repo = BuildRepo();
        await repo.BanUserAsync(NaturElskarenIdentifier, "moderator", "spam", TestContext.Current.CancellationToken);
        await repo.UnbanUserAsync(NaturElskarenIdentifier, "first-moderator", TestContext.Current.CancellationToken);

        // Act
        var result = await repo.UnbanUserAsync(NaturElskarenIdentifier, "second-moderator", TestContext.Current.CancellationToken);

        // Assert
        result.Status.Should().Be(RepositoryResultStatus.Conflict);
        var bans = await repo.GetUserByIdentifierAsync(
            NaturElskarenIdentifier, u => u.Bans.ToList(), TestContext.Current.CancellationToken);
        bans.Value.Should().NotBeNull();
        bans.Value.Should().ContainSingle().Which.LiftedBy.Should().Be("first-moderator");
    }

    [Fact]
    public async Task BanUser_WhenAlreadyBanned_ReturnsConflictAndKeepsTheFirstBan()
    {
        // Arrange
        var repo = BuildRepo();
        await repo.BanUserAsync(NaturElskarenIdentifier, "moderator", "spam", TestContext.Current.CancellationToken);

        // Act
        var result = await repo.BanUserAsync(NaturElskarenIdentifier, "second-moderator", "other", TestContext.Current.CancellationToken);

        // Assert
        result.Status.Should().Be(RepositoryResultStatus.Conflict);
        var bans = await repo.GetUserByIdentifierAsync(
            NaturElskarenIdentifier, u => u.Bans.ToList(), TestContext.Current.CancellationToken);
        bans.Value.Should().NotBeNull();
        var ban = bans.Value.Should().ContainSingle().Subject;
        ban.BannedBy.Should().Be("moderator");
        ban.Reason.Should().Be("spam");
    }

    [Fact]
    public async Task BanUser_AfterALiftedBan_AddsASecondBan()
    {
        // Arrange
        var repo = BuildRepo();
        await repo.BanUserAsync(NaturElskarenIdentifier, "moderator", "spam", TestContext.Current.CancellationToken);
        await repo.UnbanUserAsync(NaturElskarenIdentifier, "moderator", TestContext.Current.CancellationToken);

        // Act
        var result = await repo.BanUserAsync(NaturElskarenIdentifier, "second-moderator", "again", TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
        var bans = await repo.GetUserByIdentifierAsync(
            NaturElskarenIdentifier, u => u.Bans.ToList(), TestContext.Current.CancellationToken);
        bans.Value.Should().NotBeNull();
        bans.Value.Should().HaveCount(2);
        bans.Value.Should().ContainSingle(b => b.LiftedAt == null).Which.Reason.Should().Be("again");
    }

    [Fact]
    public async Task BanUser_WhenNotFound_ReturnsNotFound()
    {
        // Arrange
        var repo = BuildRepo();

        // Act
        var result = await repo.BanUserAsync("no-such-user", "moderator", null, TestContext.Current.CancellationToken);

        // Assert
        result.Status.Should().Be(RepositoryResultStatus.NotFound);
    }

    [Fact]
    public async Task GetUserIdByIdentifier_WhenFound_ReturnsId()
    {
        // Arrange
        var repo = BuildRepo();

        // Act
        var result = await repo.GetUserIdByIdentifierAsync(NaturElskarenIdentifier, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
        result.Value.Should().BeGreaterThan(0);
    }

    [Fact]
    public async Task GetUserIdByIdentifier_WhenNotFound_ReturnsNotFound()
    {
        // Arrange
        var repo = BuildRepo();

        // Act
        var result = await repo.GetUserIdByIdentifierAsync("no-such-user", TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeFalse();
        result.Status.Should().Be(RepositoryResultStatus.NotFound);
    }

    [Fact]
    public async Task GetUserByIdentifier_WhenFound_ReturnsUser()
    {
        // Arrange
        var repo = BuildRepo();

        // Act
        var result = await repo.GetUserByIdentifierAsync(NaturElskarenIdentifier, u => u.Identifier, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
        result.Value.Should().NotBeNull();
        result.Value.Should().Be(NaturElskarenIdentifier);
    }

    [Fact]
    public async Task GetUserByIdentifier_WhenNotFound_ReturnsNotFound()
    {
        // Arrange
        var repo = BuildRepo();

        // Act
        var result = await repo.GetUserByIdentifierAsync("no-such-user", u => u.Identifier, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeFalse();
        result.Status.Should().Be(RepositoryResultStatus.NotFound);
    }

    [Fact]
    public async Task GetUserByIdentifier_WhenNotFound_ForAnIdSelector_ReturnsNotFound()
    {
        // Arrange
        var repo = BuildRepo();

        // Act
        var result = await repo.GetUserByIdentifierAsync("no-such-user", u => u.Id, TestContext.Current.CancellationToken);

        // Assert
        result.Status.Should().Be(RepositoryResultStatus.NotFound);
    }

    [Fact]
    public async Task GetUserBySubject_WhenNotFound_ForAnIdSelector_ReturnsNotFound()
    {
        // Arrange
        var repo = BuildRepo();

        // Act
        var result = await repo.GetUserBySubjectAsync("no-such-uid", u => u.Id, TestContext.Current.CancellationToken);

        // Assert
        result.Status.Should().Be(RepositoryResultStatus.NotFound);
    }

    [Fact]
    public async Task GetFavoritesByUserIdentifier_WhenHasFavorites_ReturnsList()
    {
        // Arrange
        var repo = BuildRepo();

        // Act
        // keep-comment: seed, VandrarVennen has 2 favorites (Tiveden + Storsjöleden)
        var result = await repo.GetFavoritesByUserIdentifierAsync(VandrarVennenIdentifier, t => t.Identifier, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
        result.Value.Should().HaveCount(2);
    }

    [Fact]
    public async Task GetFavoritesByUserIdentifier_WhenNoFavorites_ReturnsEmpty()
    {
        // Arrange
        var repo = BuildRepo();

        // Act
        // keep-comment: seed, NaturElskaren has no favorites set
        var result = await repo.GetFavoritesByUserIdentifierAsync(NaturElskarenIdentifier, t => t.Identifier, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
        result.Value.Should().BeEmpty();
    }

    [Fact]
    public async Task GetWishListByUserIdentifier_WhenHasWishlist_ReturnsList()
    {
        // Arrange
        var repo = BuildRepo();

        // Act
        // keep-comment: seed, NaturElskaren has 2 wishlist items (Vildmarksleden + Nässehult)
        var result = await repo.GetWishListByUserIdentifierAsync(NaturElskarenIdentifier, t => t.Identifier, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
        result.Value.Should().HaveCount(2);
    }

    [Fact]
    public async Task GetWishListByUserIdentifier_WhenNoWishlist_ReturnsEmpty()
    {
        // Arrange
        var repo = BuildRepo();

        // Act
        // keep-comment: seed, VandrarVennen has no wishlist
        var result = await repo.GetWishListByUserIdentifierAsync(VandrarVennenIdentifier, t => t.Identifier, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
        result.Value.Should().BeEmpty();
    }

    [Fact]
    public async Task CreateUser_ShouldPersistAndReturn()
    {
        // Arrange
        var factory = CreateSeededFactory();
        var repo = new UserRepository(factory, NullLogger<UserRepository>.Instance);
        var newUser = new User
        {
            Identifier = Guid.NewGuid().ToString(),
            SubjectId = "brand-new-firebase-uid",
            NickName = "Glenn",
            Email = "glenn@example.com",
            MyFavorites = [],
            MyWishList = []
        };

        // Act
        var result = await repo.CreateUserAsync(newUser, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
        result.Value.Should().NotBeNull();
        result.Value.NickName.Should().Be("Glenn");

        var verify = await repo.GetUserBySubjectAsync("brand-new-firebase-uid", u => u.Identifier, TestContext.Current.CancellationToken);
        verify.IsSuccess.Should().BeTrue();
    }

    [Fact]
    public async Task AddTrailToFavorites_WhenValid_ReturnsSuccess()
    {
        // Arrange
        var repo = BuildRepo();

        // Act
        // keep-comment: seed, NaturElskaren has no favorites yet
        var result = await repo.AddTrailToUserFavoritesListAsync(NaturElskarenIdentifier, NassehultIdentifier, t => t.Identifier, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
        result.Value.Should().NotBeNull();
        result.Value.Should().Be(NassehultIdentifier);
    }

    [Fact]
    public async Task AddTrailToFavorites_WhenUserNotFound_ReturnsNotFound()
    {
        // Arrange
        var repo = BuildRepo();

        // Act
        var result = await repo.AddTrailToUserFavoritesListAsync("no-such-user", TivedenIdentifier, t => t.Identifier, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeFalse();
        result.Status.Should().Be(RepositoryResultStatus.NotFound);
    }

    [Fact]
    public async Task AddTrailToFavorites_WhenTrailNotFound_ReturnsNotFound()
    {
        // Arrange
        var repo = BuildRepo();

        // Act
        var result = await repo.AddTrailToUserFavoritesListAsync(NaturElskarenIdentifier, "no-such-trail", t => t.Identifier, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeFalse();
        result.Status.Should().Be(RepositoryResultStatus.NotFound);
    }

    [Fact]
    public async Task AddTrailToFavorites_WhenDuplicate_ReturnsConflict()
    {
        // Arrange
        var repo = BuildRepo();

        // Act
        // keep-comment: seed, VandrarVennen already has Tiveden in favorites
        var result = await repo.AddTrailToUserFavoritesListAsync(VandrarVennenIdentifier, TivedenIdentifier, t => t.Identifier, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeFalse();
        result.Status.Should().Be(RepositoryResultStatus.Conflict);
    }

    [Fact]
    public async Task AddTrailToWishList_WhenValid_ReturnsSuccess()
    {
        // Arrange
        var repo = BuildRepo();

        // Act
        // keep-comment: seed, VandrarVennen has no wishlist yet
        var result = await repo.AddTrailToUserWishListAsync(VandrarVennenIdentifier, TivedenIdentifier, t => t.Identifier, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
        result.Value.Should().NotBeNull();
        result.Value.Should().Be(TivedenIdentifier);
    }

    [Fact]
    public async Task AddTrailToWishList_WhenUserNotFound_ReturnsNotFound()
    {
        // Arrange
        var repo = BuildRepo();

        // Act
        var result = await repo.AddTrailToUserWishListAsync("no-such-user", TivedenIdentifier, t => t.Identifier, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeFalse();
        result.Status.Should().Be(RepositoryResultStatus.NotFound);
    }

    [Fact]
    public async Task AddTrailToWishList_WhenDuplicate_ReturnsConflict()
    {
        // Arrange
        var repo = BuildRepo();

        // Act
        // keep-comment: seed, NaturElskaren already has Nässehult in the wishlist
        var result = await repo.AddTrailToUserWishListAsync(NaturElskarenIdentifier, NassehultIdentifier, t => t.Identifier, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeFalse();
        result.Status.Should().Be(RepositoryResultStatus.Conflict);
    }

    [Fact]
    public async Task RemoveFromFavorites_WhenValid_ReturnsSuccess()
    {
        // Arrange
        var repo = BuildRepo();

        // Act
        var result = await repo.RemoveTrailFromUserFavoritesListAsync(VandrarVennenIdentifier, TivedenIdentifier, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
    }

    [Fact]
    public async Task RemoveFromFavorites_WhenUserNotFound_ReturnsNotFound()
    {
        // Arrange
        var repo = BuildRepo();

        // Act
        var result = await repo.RemoveTrailFromUserFavoritesListAsync("no-such-user", TivedenIdentifier, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeFalse();
        result.Status.Should().Be(RepositoryResultStatus.NotFound);
    }

    [Fact]
    public async Task RemoveFromFavorites_WhenTrailNotInList_ReturnsNotFound()
    {
        // Arrange
        var repo = BuildRepo();

        // Act
        // keep-comment: seed, NaturElskaren has no favorites
        var result = await repo.RemoveTrailFromUserFavoritesListAsync(NaturElskarenIdentifier, TivedenIdentifier, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeFalse();
        result.Status.Should().Be(RepositoryResultStatus.NotFound);
    }

    [Fact]
    public async Task RemoveFromWishList_WhenValid_ReturnsSuccess()
    {
        // Arrange
        var repo = BuildRepo();

        // Act
        var result = await repo.RemoveTrailFromUserWishListAsync(NaturElskarenIdentifier, NassehultIdentifier, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
    }

    [Fact]
    public async Task RemoveFromWishList_WhenUserNotFound_ReturnsNotFound()
    {
        // Arrange
        var repo = BuildRepo();

        // Act
        var result = await repo.RemoveTrailFromUserWishListAsync("no-such-user", NassehultIdentifier, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeFalse();
        result.Status.Should().Be(RepositoryResultStatus.NotFound);
    }

    [Fact]
    public async Task GetUserByNickName_WhenFound_ReturnsId()
    {
        // Arrange
        var repo = BuildRepo();

        // Act
        var result = await repo.GetUserByNickNameAsync("NaturElskaren", u => u.Id, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
        result.Value.Should().BePositive();
    }

    [Fact]
    public async Task GetUserByNickName_WhenNotFound_ReturnsNotFound()
    {
        // Arrange
        var repo = BuildRepo();

        // Act
        var result = await repo.GetUserByNickNameAsync("NoSuchNickname", u => u.Id, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeFalse();
        result.Status.Should().Be(RepositoryResultStatus.NotFound);
    }

    [Fact]
    public async Task CheckUserNicknameAvailability_WhenAvailable_ReturnsSuccess()
    {
        // Arrange
        var repo = BuildRepo();

        // Act
        var result = await repo.CheckUserNicknameAvaliability("BrandNewNickname", TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
    }

    [Fact]
    public async Task CheckUserNicknameAvailability_WhenTaken_ReturnsConflict()
    {
        // Arrange
        var repo = BuildRepo();

        // Act
        var result = await repo.CheckUserNicknameAvaliability("NaturElskaren", TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeFalse();
        result.Status.Should().Be(RepositoryResultStatus.Conflict);
    }
}
