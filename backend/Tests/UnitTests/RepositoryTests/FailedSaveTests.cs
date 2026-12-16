// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Logging;

namespace UnitTests.RepositoryTests;

// A lost race and a real failure both arrive as DbUpdateException. keep-comment: only the first may be reported as anything but an error
public class FailedSaveTests : TestBase
{
    private const string UniqueViolationState = "23505";
    private const string ForeignKeyViolationState = "23503";
    private const string ContributedTrail = "con-1a1b2c3d-4e5f-6a7b-8c9d-0e1f2a3b4c5d";

    private readonly RecordingLogger<UserRepository> _userLogger = new();

    private sealed class FailingSave(string sqlState) : SaveChangesInterceptor
    {
        public override ValueTask<InterceptionResult<int>> SavingChangesAsync(
            DbContextEventData eventData, InterceptionResult<int> result, CancellationToken cancellationToken = default)
        {
            throw new DbUpdateException("save failed", new FakeDbException(sqlState));
        }
    }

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
            new FailingSave(sqlState));
    }

    [Theory]
    [InlineData(UniqueViolationState, RepositoryResultStatus.Success)]
    [InlineData(ForeignKeyViolationState, RepositoryResultStatus.Error)]
    public async Task SetTrailLike(string sqlState, RepositoryResultStatus expected)
    {
        var result = await new TrailRepository(Failing(sqlState), new RecordingLogger<TrailRepository>())
            .SetTrailLikeAsync(ContributedTrail, Utilities.Identifiers.User, true, TestContext.Current.CancellationToken);

        result.Status.Should().Be(expected);
    }

    [Theory]
    [InlineData(UniqueViolationState, RepositoryResultStatus.Conflict)]
    [InlineData(ForeignKeyViolationState, RepositoryResultStatus.Error)]
    public async Task AddTrailToFavoritesAndWishList(string sqlState, RepositoryResultStatus expected)
    {
        // Arrange
        var repo = new UserRepository(Failing(sqlState), _userLogger);

        // Act
        var favorite = await repo.AddTrailToUserFavoritesListAsync(Utilities.Identifiers.User, ContributedTrail, t => t.Name, TestContext.Current.CancellationToken);
        var wish = await repo.AddTrailToUserWishListAsync(Utilities.Identifiers.User, ContributedTrail, t => t.Name, TestContext.Current.CancellationToken);

        // Assert
        favorite.Status.Should().Be(expected);
        wish.Status.Should().Be(expected);
        _userLogger.Entries.Count(e => e.Level == LogLevel.Error).Should().Be(expected == RepositoryResultStatus.Error ? 2 : 0);
    }

    [Fact]
    public async Task BanBlockAndInterest_ThatWereNeverSaved_AreErrors()
    {
        // Arrange
        var factory = Failing(UniqueViolationState);

        // Act
        var ban = await new UserRepository(factory, _userLogger).BanUserAsync(Utilities.Identifiers.User, "admin", null, TestContext.Current.CancellationToken);
        var block = await new UserBlockRepository(factory, new RecordingLogger<UserBlockRepository>()).BlockAsync(1, 5, TestContext.Current.CancellationToken);
        var interest = await new EventParticipantRepository(factory, new RecordingLogger<EventParticipantRepository>()).MarkInterestedAsync(99, 1, TestContext.Current.CancellationToken);

        // Assert
        ban.Status.Should().Be(RepositoryResultStatus.Error);
        block.Status.Should().Be(RepositoryResultStatus.Error);
        interest.Status.Should().Be(RepositoryResultStatus.Error);
        _userLogger.Entries.Should().ContainSingle().Which.Exception.Should().BeOfType<DbUpdateException>();
    }
}
