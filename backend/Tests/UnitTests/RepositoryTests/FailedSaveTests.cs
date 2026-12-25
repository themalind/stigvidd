// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;

namespace UnitTests.RepositoryTests;

// A lost race and a real failure both arrive as DbUpdateException. keep-comment: only the first may be reported as anything but an error
public class FailedSaveTests : TestBase
{
    private const string UniqueViolationState = "23505";
    private const string ForeignKeyViolationState = "23503";
    private const string ContributedTrail = "con-1a1b2c3d-4e5f-6a7b-8c9d-0e1f2a3b4c5d";

    private static IDbContextFactory<StigViddDbContext> Failing(string sqlState)
    {
        return CreateSeededFactory(
            db => db.Trails.Add(new Trail
            {
                Identifier = ContributedTrail,
                Name = "Användarleden",
                TrailLength = 2m,
                IsVerified = true,
                GeoPath = Utilities.GeoPath((12.94, 57.72), (12.95, 57.73)),
                Contribution = new TrailContribution { SubmittedByUserId = 2, ShowSubmitterName = true },
            }),
            new FailingSave(new DbUpdateException("save failed", new FakeDbException(sqlState))));
    }

    [Fact]
    public async Task SetTrailLike_WhenAnotherRequestWonTheRace_Succeeds()
    {
        var result = await new TrailRepository(Failing(UniqueViolationState))
            .SetTrailLikeAsync(ContributedTrail, Utilities.Identifiers.User, true, TestContext.Current.CancellationToken);

        result.Status.Should().Be(RepositoryResultStatus.Success);
    }

    [Fact]
    public async Task SetTrailLike_PassesAnyOtherErrorOn()
    {
        var like = () => new TrailRepository(Failing(ForeignKeyViolationState))
            .SetTrailLikeAsync(ContributedTrail, Utilities.Identifiers.User, true, TestContext.Current.CancellationToken);

        await like.Should().ThrowAsync<DbUpdateException>();
    }

    [Fact]
    public async Task AddTrailToFavoritesAndWishList_WhenAnotherRequestWonTheRace_IsAConflict()
    {
        var repo = new UserRepository(Failing(UniqueViolationState));

        var favorite = await repo.AddTrailToUserFavoritesListAsync(Utilities.Identifiers.User, ContributedTrail, t => t.Name, TestContext.Current.CancellationToken);
        var wish = await repo.AddTrailToUserWishListAsync(Utilities.Identifiers.User, ContributedTrail, t => t.Name, TestContext.Current.CancellationToken);

        favorite.Status.Should().Be(RepositoryResultStatus.Conflict);
        wish.Status.Should().Be(RepositoryResultStatus.Conflict);
    }

    [Fact]
    public async Task AddTrailToFavoritesAndWishList_PassesAnyOtherErrorOn()
    {
        var repo = new UserRepository(Failing(ForeignKeyViolationState));

        var favorite = () => repo.AddTrailToUserFavoritesListAsync(Utilities.Identifiers.User, ContributedTrail, t => t.Name, TestContext.Current.CancellationToken);
        var wish = () => repo.AddTrailToUserWishListAsync(Utilities.Identifiers.User, ContributedTrail, t => t.Name, TestContext.Current.CancellationToken);

        await favorite.Should().ThrowAsync<DbUpdateException>();
        await wish.Should().ThrowAsync<DbUpdateException>();
    }

    [Theory]
    [InlineData(UniqueViolationState, true)]
    [InlineData(ForeignKeyViolationState, false)]
    public async Task CreateUser_AnswersConflictOnlyForALostRace(string sqlState, bool isLostRace)
    {
        var user = new User { Identifier = "new-user", SubjectId = "new-subject", NickName = "Ny", Email = "ny@example.local" };

        var create = () => new UserRepository(Failing(sqlState)).CreateUserAsync(user, TestContext.Current.CancellationToken);

        if (isLostRace)
            (await create()).Status.Should().Be(RepositoryResultStatus.Conflict);
        else
            await create.Should().ThrowAsync<DbUpdateException>();
    }

    [Theory]
    [InlineData(UniqueViolationState, true)]
    [InlineData(ForeignKeyViolationState, false)]
    public async Task SendFriendRequest_AnswersConflictOnlyForALostRace(string sqlState, bool isLostRace)
    {
        var send = () => new FriendRepository(Failing(sqlState)).SendRequestAsync(1, 5, TestContext.Current.CancellationToken);

        if (isLostRace)
            (await send()).Status.Should().Be(RepositoryResultStatus.Conflict);
        else
            await send.Should().ThrowAsync<DbUpdateException>();
    }

    [Fact]
    public async Task Interest_ThatWasNeverSaved_PassesTheErrorOn()
    {
        var repo = new EventParticipantRepository(Failing(UniqueViolationState), new RecordingLogger<EventParticipantRepository>());

        var mark = () => repo.MarkInterestedAsync(99, 1, TestContext.Current.CancellationToken);

        await mark.Should().ThrowAsync<DbUpdateException>();
    }

    [Fact]
    public async Task BanAndBlock_ThatWereNeverSaved_PassTheErrorOn()
    {
        var factory = Failing(UniqueViolationState);

        var ban = () => new UserRepository(factory).BanUserAsync(Utilities.Identifiers.User, "admin", null, TestContext.Current.CancellationToken);
        var block = () => new UserBlockRepository(factory).BlockAsync(1, 5, TestContext.Current.CancellationToken);

        await ban.Should().ThrowAsync<DbUpdateException>();
        await block.Should().ThrowAsync<DbUpdateException>();
    }
}
