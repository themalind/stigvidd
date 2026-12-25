// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Infrastructure.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Configuration;
using Moq;
using Npgsql;

namespace UnitTests.RepositoryTests;

public class TrailObstacleRepositoryTests : TestBase
{
    private const string TivedenIdentifier = "11a1b2c3-d4e5-4f6a-7b8c-9d0e1f2a3b4c";   // has Obstacle1 (active) + Obstacle4 (40 days old)
    private const string TangaledenIdentifier = "33c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e"; // has Obstacle3 (3 solved votes)
    private const string GesebolIdentifier = "55e5f6a7-b8c9-4d0e-1f2a-3b4c5d6e7f8a";   // no obstacles

    private const string Obstacle1Identifier = "ob1a1b2c3-d4e5-4f6a-7b8c-9d0e1f2a3b4c"; // Tiveden, 0 votes, userId=1
    private const string Obstacle2Identifier = "ob2b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d"; // Storsjöleden, userId=2, 1 vote
    private const string Obstacle4Identifier = "ob4d4e5f6-a7b8-4c9d-0e1f-2a3b4c5d6e7f"; // Tiveden, 40 days old (filtered)
    private const string OtherObstacleIdentifier = "ob5e5f6a7-b8c9-4d0e-1f2a-3b4c5d6e7f8a"; // added per test, IssueType.Other

    private const string Obstacle3Identifier = "ob3c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e"; // Tångaleden, 3 solved votes (expired)

    private const int UserId1 = 1;
    private const string UserIdentifier1 = "a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d";
    private const int ObstacleId2 = 2;
    private const int ObstacleId3 = 3;

    // Empty configuration: the tests assert on the retention defaults, 30 days and 3 votes.
    private static TrailObstacleRepository BuildRepo(IDbContextFactory<StigViddDbContext> factory)
    {
        return new(factory, new ConfigurationBuilder().Build());
    }

    private static IDbContextFactory<StigViddDbContext> CreateFactoryWithObstacleAt(DateTime createdAt)
    {
        var options = new DbContextOptionsBuilder<StigViddDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString())
            .ConfigureWarnings(w => w.Ignore(InMemoryEventId.TransactionIgnoredWarning))
            .Options;

        using var ctx = new StigViddDbContext(options);
        ctx.Trails.Add(new Trail { Id = 10, Identifier = TivedenIdentifier, Name = "Test", TrailLength = 5, City = "Test" });
        ctx.Users.Add(new User { Id = 10, Identifier = "test-user", Email = "test@test.com", NickName = "Test", SubjectId = "uid" });
        ctx.TrailObstacles.Add(new TrailObstacle
        {
            Id = 10,
            Identifier = "boundary-obstacle",
            Description = "Boundary obstacle",
            IssueType = TrailIssueType.Mud,
            TrailId = 10,
            UserId = 10,
            CreatedAt = createdAt,
            LastUpdatedAt = createdAt
        });
        ctx.SaveChanges();

        var mock = new Mock<IDbContextFactory<StigViddDbContext>>();
        mock.Setup(f => f.CreateDbContextAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync(() => new StigViddDbContext(options));
        return mock.Object;
    }

    [Fact]
    public async Task GetObstaclesByTrail_WhenObstaclesExist_ReturnsActiveOnes()
    {
        // Arrange
        var repo = BuildRepo(CreateSeededFactory());

        // Act
        var result = await repo.GetTrailObstaclesByTrailIdentifierAsync(TivedenIdentifier, [], to => to.Identifier, TestContext.Current.CancellationToken);

        // Assert
        result.Should().HaveCount(1); // Obstacle4 (40 days old) is filtered out
    }

    [Fact]
    public async Task GetObstaclesByTrail_WhenNoObstacles_ReturnsEmpty()
    {
        // Arrange
        var repo = BuildRepo(CreateSeededFactory());

        // Act
        var result = await repo.GetTrailObstaclesByTrailIdentifierAsync(GesebolIdentifier, [], to => to.Identifier, TestContext.Current.CancellationToken);

        // Assert
        result.Should().BeEmpty();
    }

    [Fact]
    public async Task GetObstaclesByTrail_FiltersObstaclesOlderThan30Days()
    {
        // Arrange
        var repo = BuildRepo(CreateSeededFactory());

        // Act
        var result = await repo.GetTrailObstaclesByTrailIdentifierAsync(TivedenIdentifier, [], to => to.Identifier, TestContext.Current.CancellationToken);

        // Assert
        result.Should().NotContain(Obstacle4Identifier);
    }

    [Fact]
    public async Task GetObstaclesByTrail_FiltersObstaclesWithThreeOrMoreSolvedVotes()
    {
        // Arrange
        var repo = BuildRepo(CreateSeededFactory());

        // Act
        // Obstacle3 on Tångaleden has exactly 3 solved votes
        var result = await repo.GetTrailObstaclesByTrailIdentifierAsync(TangaledenIdentifier, [], to => to.Identifier, TestContext.Current.CancellationToken);

        // Assert
        result.Should().BeEmpty();
    }

    [Fact]
    public async Task GetObstaclesByTrail_ObstacleExactly30DaysOld_IsExcluded()
    {
        // Arrange
        var repo = BuildRepo(CreateFactoryWithObstacleAt(DateTime.UtcNow.AddDays(-30)));

        // Act
        var result = await repo.GetTrailObstaclesByTrailIdentifierAsync(TivedenIdentifier, [], to => to.Identifier, TestContext.Current.CancellationToken);

        // Assert
        result.Should().BeEmpty();
    }

    [Fact]
    public async Task GetObstaclesByTrail_ObstacleJustUnder30DaysOld_IsIncluded()
    {
        // Arrange
        var repo = BuildRepo(CreateFactoryWithObstacleAt(DateTime.UtcNow.AddDays(-29)));

        // Act
        var result = await repo.GetTrailObstaclesByTrailIdentifierAsync(TivedenIdentifier, [], to => to.Identifier, TestContext.Current.CancellationToken);

        // Assert
        result.Should().HaveCount(1);
    }

    [Fact]
    public async Task GetObstacleByIdentifier_WhenFound_ReturnsSuccess()
    {
        // Arrange
        var repo = BuildRepo(CreateSeededFactory());

        // Act
        var result = await repo.GetTrailObstacleByIdentifierAsync(Obstacle1Identifier, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
        result.Value.Should().NotBeNull();
        result.Value.Identifier.Should().Be(Obstacle1Identifier);
    }

    [Fact]
    public async Task GetObstacleByIdentifier_WhenNotFound_ReturnsNotFound()
    {
        // Arrange
        var repo = BuildRepo(CreateSeededFactory());

        // Act
        var result = await repo.GetTrailObstacleByIdentifierAsync("no-such-obstacle", TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeFalse();
        result.Status.Should().Be(RepositoryResultStatus.NotFound);
    }

    [Fact]
    public async Task GetObstacleByIdentifierAndUserId_WhenFound_ReturnsSuccess()
    {
        // Arrange
        var repo = BuildRepo(CreateSeededFactory());

        // Act
        var result = await repo.GetTrailObstacleByIdentifierAndUserIdAsync(Obstacle1Identifier, UserId1, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
    }

    [Fact]
    public async Task GetObstacleByIdentifierAndUserId_WhenWrongUser_ReturnsNotFound()
    {
        // Arrange
        var repo = BuildRepo(CreateSeededFactory());

        // Act
        var result = await repo.GetTrailObstacleByIdentifierAndUserIdAsync(Obstacle1Identifier, 99, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeFalse();
        result.Status.Should().Be(RepositoryResultStatus.NotFound);
    }

    [Fact]
    public async Task AddTrailObstacle_ShouldPersistAndReturn()
    {
        // Arrange
        var factory = CreateSeededFactory();
        var repo = BuildRepo(factory);
        var obstacle = new TrailObstacle
        {
            Identifier = Guid.NewGuid().ToString(),
            Description = "New obstacle",
            IssueType = TrailIssueType.Mud,
            TrailId = 1,
            UserId = 1
        };

        // Act
        var result = await repo.AddTrailObstacleAsync(obstacle, TestContext.Current.CancellationToken);

        // Assert
        result.Description.Should().Be("New obstacle");

        var verify = await repo.GetTrailObstacleByIdentifierAsync(obstacle.Identifier, TestContext.Current.CancellationToken);
        verify.IsSuccess.Should().BeTrue();
    }

    [Fact]
    public async Task UpdateTrailObstacle_ShouldPersistChanges()
    {
        // Arrange
        var factory = CreateSeededFactory();
        var repo = BuildRepo(factory);
        var found = await repo.GetTrailObstacleByIdentifierAsync(Obstacle1Identifier, TestContext.Current.CancellationToken);
        found.IsSuccess.Should().BeTrue();
        found.Value.Should().NotBeNull();
        var obstacle = found.Value;
        obstacle.Description = "Updated description";
        obstacle.IssueType = TrailIssueType.Flooding;

        // Act
        await repo.UpdateTrailObstacleAsync(obstacle, TestContext.Current.CancellationToken);

        // Assert
        var verify = await repo.GetTrailObstacleByIdentifierAsync(Obstacle1Identifier, TestContext.Current.CancellationToken);
        verify.Value.Should().NotBeNull();
        verify.Value.Description.Should().Be("Updated description");
        verify.Value.IssueType.Should().Be(TrailIssueType.Flooding);
    }

    [Fact]
    public async Task UpdateTrailObstacle_SetsLastUpdatedAtToUtcNow()
    {
        // Arrange
        var factory = CreateSeededFactory();
        var repo = BuildRepo(factory);
        var found = await repo.GetTrailObstacleByIdentifierAsync(Obstacle1Identifier, TestContext.Current.CancellationToken);
        found.IsSuccess.Should().BeTrue();

        var obstacle = found.Value;
        obstacle.Should().NotBeNull();

        var before = DateTime.UtcNow;

        // Act
        await repo.UpdateTrailObstacleAsync(obstacle, TestContext.Current.CancellationToken);
        var after = DateTime.UtcNow;

        // Assert
        var persisted = await repo.GetTrailObstacleByIdentifierAsync(Obstacle1Identifier, TestContext.Current.CancellationToken);
        persisted.IsSuccess.Should().BeTrue();

        var persistedValue = persisted.Value;
        persistedValue.Should().NotBeNull();
        persistedValue.LastUpdatedAt.Should().BeOnOrAfter(before).And.BeOnOrBefore(after);
    }

    [Fact]
    public async Task UpdateTrailObstacle_OverwritesPreviousLastUpdatedAt()
    {
        // Arrange
        var factory = CreateSeededFactory();
        var repo = BuildRepo(factory);
        var found = await repo.GetTrailObstacleByIdentifierAsync(Obstacle1Identifier, TestContext.Current.CancellationToken);
        found.IsSuccess.Should().BeTrue();

        var obstacle = found.Value;
        obstacle.Should().NotBeNull();

        var originalLastUpdatedAt = obstacle.LastUpdatedAt;

        // Act
        await repo.UpdateTrailObstacleAsync(obstacle, TestContext.Current.CancellationToken);

        // Assert
        var persisted = await repo.GetTrailObstacleByIdentifierAsync(Obstacle1Identifier, TestContext.Current.CancellationToken);
        persisted.IsSuccess.Should().BeTrue();

        var persistedValue = persisted.Value;
        persistedValue.Should().NotBeNull();
        persistedValue.LastUpdatedAt.Should().NotBe(originalLastUpdatedAt);
    }

    [Fact]
    public async Task DeleteTrailObstacle_ShouldRemoveFromDatabase()
    {
        // Arrange
        var factory = CreateSeededFactory();
        var repo = BuildRepo(factory);
        var found = await repo.GetTrailObstacleByIdentifierAsync(Obstacle1Identifier, TestContext.Current.CancellationToken);

        // Act
        found.Value.Should().NotBeNull();
        await repo.DeleteTrailObstacleAsync(found.Value, TestContext.Current.CancellationToken);

        // Assert
        var verify = await repo.GetTrailObstacleByIdentifierAsync(Obstacle1Identifier, TestContext.Current.CancellationToken);
        verify.IsSuccess.Should().BeFalse();
    }

    [Fact]
    public async Task GetSolvedVoteByObstacleIdAndUserId_WhenFound_ReturnsSuccess()
    {
        // Arrange
        var repo = BuildRepo(CreateSeededFactory());

        // Act
        var result = await repo.GetSolvedVoteByObstacleIdAndUserIdAsync(ObstacleId2, UserId1, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
    }

    [Fact]
    public async Task GetSolvedVoteByObstacleIdAndUserId_WhenNotFound_ReturnsNotFound()
    {
        // Arrange
        var repo = BuildRepo(CreateSeededFactory());

        // Act
        var result = await repo.GetSolvedVoteByObstacleIdAndUserIdAsync(99, 99, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeFalse();
        result.Status.Should().Be(RepositoryResultStatus.NotFound);
    }

    [Fact]
    public async Task AddSolvedVote_ShouldPersist()
    {
        // Arrange
        var factory = CreateSeededFactory();
        var repo = BuildRepo(factory);
        var vote = new TrailObstacleSolvedVote
        {
            Identifier = Guid.NewGuid().ToString(),
            TrailObstacleId = 1,
            UserId = 2
        };

        // Act
        var addResult = await repo.AddSolvedVoteAsync(vote, TestContext.Current.CancellationToken);

        // Assert
        addResult.IsSuccess.Should().BeTrue();

        var verify = await repo.GetSolvedVoteByObstacleIdAndUserIdAsync(1, 2, TestContext.Current.CancellationToken);
        verify.IsSuccess.Should().BeTrue();
    }

    [Fact]
    public async Task AddSolvedVote_WhenTheDatabaseRefusesASecondVote_ReturnsConflict()
    {
        // Arrange
        var uniqueViolation = new DbUpdateException("save failed", new PostgresException(
            "duplicate key", "ERROR", "ERROR", "23505", constraintName: "IX_TrailObstacleSolvedVotes_TrailObstacleId_UserId"));
        var repo = BuildRepo(CreateSeededFactory(interceptor: new FailingSave(uniqueViolation)));

        // Act
        var result = await repo.AddSolvedVoteAsync(new TrailObstacleSolvedVote { TrailObstacleId = 1, UserId = 2 }, TestContext.Current.CancellationToken);

        // Assert
        result.Status.Should().Be(RepositoryResultStatus.Conflict);
    }

    [Fact]
    public async Task AddSolvedVote_WhenTheSaveFailsForAnotherReason_PassesTheErrorOn()
    {
        // Arrange
        var foreignKeyViolation = new DbUpdateException("save failed", new FakeDbException("23503"));
        var repo = BuildRepo(CreateSeededFactory(interceptor: new FailingSave(foreignKeyViolation)));

        // Act
        var add = () => repo.AddSolvedVoteAsync(new TrailObstacleSolvedVote { TrailObstacleId = 1, UserId = 2 }, TestContext.Current.CancellationToken);

        // Assert
        (await add.Should().ThrowAsync<DbUpdateException>()).Which.Should().BeSameAs(foreignKeyViolation);
    }

    [Fact]
    public async Task DeleteSolvedVote_ShouldRemove()
    {
        // Arrange
        var factory = CreateSeededFactory();
        var repo = BuildRepo(factory);
        var vote = await repo.GetSolvedVoteByObstacleIdAndUserIdAsync(ObstacleId2, UserId1, TestContext.Current.CancellationToken);
        vote.IsSuccess.Should().BeTrue();

        // Act
        vote.Value.Should().NotBeNull();
        await repo.DeleteSolvedVoteAsync(vote.Value, TestContext.Current.CancellationToken);

        // Assert
        var verify = await repo.GetSolvedVoteByObstacleIdAndUserIdAsync(ObstacleId2, UserId1, TestContext.Current.CancellationToken);
        verify.IsSuccess.Should().BeFalse();
    }

    [Fact]
    public async Task DeleteExpiredObstacles_RemovesTheRowsThatAreNoLongerShown()
    {
        // Arrange — Obstacle4 is 40 days old and Obstacle3 has 3 solved votes; both are expired
        var factory = CreateSeededFactory();
        var repo = BuildRepo(factory);

        // Act
        var result = await repo.DeleteExpiredObstaclesAsync(TestContext.Current.CancellationToken);

        // Assert
        result.Count.Should().Be(2);

        var expiredByAge = await repo.GetTrailObstacleByIdentifierAsync(Obstacle4Identifier, TestContext.Current.CancellationToken);
        expiredByAge.IsSuccess.Should().BeFalse();

        var expiredByVotes = await repo.GetTrailObstacleByIdentifierAsync(Obstacle3Identifier, TestContext.Current.CancellationToken);
        expiredByVotes.IsSuccess.Should().BeFalse();

        var stillActive = await repo.GetTrailObstacleByIdentifierAsync(Obstacle1Identifier, TestContext.Current.CancellationToken);
        stillActive.IsSuccess.Should().BeTrue();
    }

    [Fact]
    public async Task DeleteExpiredObstacles_TakesTheSolvedVotesWithIt()
    {
        // Arrange — Obstacle3 carries the three votes that expired it
        var factory = CreateSeededFactory();
        var repo = BuildRepo(factory);

        // Act
        await repo.DeleteExpiredObstaclesAsync(TestContext.Current.CancellationToken);

        // Assert
        using var context = await factory.CreateDbContextAsync(TestContext.Current.CancellationToken);
        context.TrailObstacleSolvedVotes.Should().NotContain(sv => sv.TrailObstacleId == ObstacleId3);

        // The vote on the still-active Obstacle2 is untouched
        context.TrailObstacleSolvedVotes.Should().Contain(sv => sv.TrailObstacleId == ObstacleId2);
    }

    [Fact]
    public async Task DeleteExpiredObstacles_WhenNothingHasExpired_ReturnsZero()
    {
        // Arrange — a single obstacle one day short of the retention period
        var repo = BuildRepo(CreateFactoryWithObstacleAt(DateTime.UtcNow.AddDays(-29)));

        // Act
        var result = await repo.DeleteExpiredObstaclesAsync(TestContext.Current.CancellationToken);

        // Assert
        result.Count.Should().Be(0);
    }

    [Theory]
    [InlineData("ObstacleRetention:Days", "0")]
    [InlineData("ObstacleRetention:Days", "-1")]
    [InlineData("ObstacleRetention:SolvedVotesToHide", "0")]
    public async Task DeleteExpiredObstacles_WithALimitThatIsNotPositive_KeepsActiveObstacles(string key, string value)
    {
        // Arrange
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?> { [key] = value })
            .Build();
        var repo = new TrailObstacleRepository(CreateFactoryWithObstacleAt(DateTime.UtcNow.AddDays(-5)), configuration);

        // Act
        var result = await repo.DeleteExpiredObstaclesAsync(TestContext.Current.CancellationToken);

        // Assert
        result.Count.Should().Be(0);
    }

    [Fact]
    public async Task DeleteExpiredObstacles_DeletesExactlyWhatTheTrailViewStopsShowing()
    {
        // Arrange — an obstacle exactly at the boundary must be hidden and deleted the same day
        var factory = CreateFactoryWithObstacleAt(DateTime.UtcNow.AddDays(-30));
        var repo = BuildRepo(factory);
        var shown = await repo.GetTrailObstaclesByTrailIdentifierAsync(TivedenIdentifier, [], to => to.Identifier, TestContext.Current.CancellationToken);
        shown.Should().BeEmpty();

        // Act
        var result = await repo.DeleteExpiredObstaclesAsync(TestContext.Current.CancellationToken);

        // Assert
        result.Count.Should().Be(1);
    }

    [Fact]
    public async Task DeleteAccount_RemovesTheirObstacleImagesAndReturnsTheFiles()
    {
        // Arrange — Obstacle1 belongs to UserIdentifier1, ObstacleId2 to someone else
        var factory = CreateSeededFactory(db =>
        {
            var theirs = db.TrailObstacles.IgnoreQueryFilters(["Moderation"]).Single(o => o.Identifier == Obstacle1Identifier);
            db.TrailObstacleImages.Add(new TrailObstacleImage { ImageUrl = "obstacles/theirs.jpg", TrailObstacleId = theirs.Id });
            db.TrailObstacleImages.Add(new TrailObstacleImage { ImageUrl = "obstacles/other.jpg", TrailObstacleId = ObstacleId2 });
        });

        // Act
        var result = await DeleteAccountAsync(factory, UserIdentifier1);

        // Assert
        result.IsSuccess.Should().BeTrue();
        result.Value.Should().NotBeNull();
        result.Value.FileUrls.Should().Contain("obstacles/theirs.jpg").And.NotContain("obstacles/other.jpg");

        using var context = await factory.CreateDbContextAsync(TestContext.Current.CancellationToken);
        context.TrailObstacleImages.Select(i => i.ImageUrl).Should().Equal("obstacles/other.jpg");
    }

    [Fact]
    public async Task ReportHandlerDelete_HandsOverTheObstacleImageFiles()
    {
        // Arrange
        var factory = CreateSeededFactory(db =>
            db.TrailObstacleImages.Add(new TrailObstacleImage { ImageUrl = "obstacles/reported.jpg", TrailObstacleId = ObstacleId2 }));
        var effects = new ContentDeletionEffects();

        // Act
        using var context = await factory.CreateDbContextAsync(TestContext.Current.CancellationToken);
        var deleted = await new Core.Repositories.Reporting.TrailObstacleReportHandler().DeleteAsync(context, ObstacleId2, effects, TestContext.Current.CancellationToken);
        await context.SaveChangesAsync(TestContext.Current.CancellationToken);

        // Assert
        deleted.Should().BeTrue();
        effects.ImageUrls.Should().Equal("obstacles/reported.jpg");
        context.TrailObstacleImages.Should().BeEmpty();
    }

    [Fact]
    public async Task DeleteExpiredObstacles_ReturnsTheImageUrlsOfOnlyTheDeletedRows()
    {
        // Arrange — Obstacle3 is expired, ObstacleId2 is still active
        var factory = CreateSeededFactory();
        using (var seed = await factory.CreateDbContextAsync(TestContext.Current.CancellationToken))
        {
            seed.TrailObstacleImages.Add(new TrailObstacleImage { ImageUrl = "obstacles/expired.jpg", TrailObstacleId = ObstacleId3 });
            seed.TrailObstacleImages.Add(new TrailObstacleImage { ImageUrl = "obstacles/active.jpg", TrailObstacleId = ObstacleId2 });
            await seed.SaveChangesAsync(TestContext.Current.CancellationToken);
        }

        // Act
        var result = await BuildRepo(factory).DeleteExpiredObstaclesAsync(TestContext.Current.CancellationToken);

        // Assert
        result.ImageUrls.Should().Equal("obstacles/expired.jpg");

        using var context = await factory.CreateDbContextAsync(TestContext.Current.CancellationToken);
        context.TrailObstacleImages.Select(i => i.ImageUrl).Should().Equal("obstacles/active.jpg");
    }

    [Fact]
    public async Task DeleteAccount_ClearsTheObstacleDescriptionExceptForOther()
    {
        // Arrange — user 1 owns Obstacle1 (FallenTree) plus an Other report added here
        var factory = CreateSeededFactory(ctx => ctx.TrailObstacles.Add(new TrailObstacle
        {
            Id = 100,
            Identifier = OtherObstacleIdentifier,
            Description = "Vägen är avstängd av en markägare som satt upp en kedja.",
            IssueType = TrailIssueType.Other,
            TrailId = 1,
            UserId = UserId1,
            CreatedAt = DateTime.UtcNow.AddDays(-3),
            LastUpdatedAt = DateTime.UtcNow.AddDays(-3)
        }));
        var repo = BuildRepo(factory);
        var otherBefore = await repo.GetTrailObstacleByIdentifierAsync(OtherObstacleIdentifier, TestContext.Current.CancellationToken);

        // Act
        await DeleteAccountAsync(factory, UserIdentifier1);

        // Assert
        var categorized = await repo.GetTrailObstacleByIdentifierAsync(Obstacle1Identifier, TestContext.Current.CancellationToken);
        categorized.IsSuccess.Should().BeTrue();
        categorized.Value.Should().NotBeNull();
        categorized.Value.Description.Should().BeEmpty();
        categorized.Value.IssueType.Should().Be(TrailIssueType.FallenTree);

        // Other keeps its description
        var other = await repo.GetTrailObstacleByIdentifierAsync(OtherObstacleIdentifier, TestContext.Current.CancellationToken);
        other.IsSuccess.Should().BeTrue();
        other.Value.Should().NotBeNull();
        otherBefore.Value.Should().NotBeNull();
        other.Value.Description.Should().Be(otherBefore.Value.Description);
    }

    [Fact]
    public async Task DeleteAccount_LeavesOtherUsersObstaclesAlone()
    {
        // Arrange — Obstacle2 belongs to user 2 and carries a solved vote from user 1
        var factory = CreateSeededFactory();
        var repo = BuildRepo(factory);
        var before = await repo.GetTrailObstacleByIdentifierAsync(Obstacle2Identifier, TestContext.Current.CancellationToken);

        // Act
        await DeleteAccountAsync(factory, UserIdentifier1);

        // Assert
        var untouched = await repo.GetTrailObstacleByIdentifierAsync(Obstacle2Identifier, TestContext.Current.CancellationToken);
        untouched.Value.Should().NotBeNull();
        before.Value.Should().NotBeNull();
        untouched.Value.Description.Should().Be(before.Value.Description);
    }

    private static IDbContextFactory<StigViddDbContext> CreateFactoryWithObstacle2Images(params string[] identifiers)
    {
        return CreateSeededFactory(db =>
        {
            foreach (var identifier in identifiers)
            {
                db.TrailObstacleImages.Add(new TrailObstacleImage { Identifier = identifier, ImageUrl = $"obstacles/{identifier}.jpg", TrailObstacleId = ObstacleId2 });
            }
        });
    }

    private static TrailObstacleUpdate EditOfObstacle2(string description, string[] removed, string[] added)
    {
        return new TrailObstacleUpdate(ObstacleId2, description, TrailIssueType.Flooding, removed, added, 3, new DateTime(2026, 11, 29, 10, 0, 0, DateTimeKind.Utc));
    }

    [Fact]
    public async Task UpdateWithImages_SavesFieldsAndSwapsImages()
    {
        // Arrange
        var factory = CreateFactoryWithObstacle2Images("img-a", "img-b");

        // Act
        var result = await BuildRepo(factory).UpdateTrailObstacleWithImagesAsync(
            EditOfObstacle2("Ny text om hindret", ["img-a"], ["obstacles/new.jpg"]), TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
        result.Value.Should().NotBeNull();
        result.Value.RemovedImageUrls.Should().Equal("obstacles/img-a.jpg");

        await using var context = await factory.CreateDbContextAsync(TestContext.Current.CancellationToken);
        var stored = await context.TrailObstacles.Include(o => o.Images).SingleAsync(o => o.Id == ObstacleId2, TestContext.Current.CancellationToken);
        stored.Description.Should().Be("Ny text om hindret");
        stored.IssueType.Should().Be(TrailIssueType.Flooding);
        stored.LastUpdatedAt.Should().Be(new DateTime(2026, 11, 29, 10, 0, 0, DateTimeKind.Utc));
        stored.Images.Select(i => i.ImageUrl).Should().BeEquivalentTo(["obstacles/img-b.jpg", "obstacles/new.jpg"]);
    }

    [Fact]
    public async Task UpdateWithImages_PastTheImageLimit_ReturnsConflictAndSavesNothing()
    {
        // Arrange
        var factory = CreateFactoryWithObstacle2Images("img-a", "img-b");

        // Act
        var result = await BuildRepo(factory).UpdateTrailObstacleWithImagesAsync(
            EditOfObstacle2("Ny text om hindret", [], ["obstacles/x.jpg", "obstacles/y.jpg"]), TestContext.Current.CancellationToken);

        // Assert
        result.Status.Should().Be(RepositoryResultStatus.Conflict);

        await using var context = await factory.CreateDbContextAsync(TestContext.Current.CancellationToken);
        (await context.TrailObstacleImages.CountAsync(i => i.TrailObstacleId == ObstacleId2, TestContext.Current.CancellationToken)).Should().Be(2);
        (await context.TrailObstacles.SingleAsync(o => o.Id == ObstacleId2, TestContext.Current.CancellationToken)).Description.Should().NotBe("Ny text om hindret");
    }

    [Fact]
    public async Task UpdateWithImages_LeavingNeitherTextNorImage_ReturnsConflict()
    {
        // Arrange
        var factory = CreateFactoryWithObstacle2Images("img-a");

        // Act
        var result = await BuildRepo(factory).UpdateTrailObstacleWithImagesAsync(
            EditOfObstacle2("", ["img-a"], []), TestContext.Current.CancellationToken);

        // Assert
        result.Status.Should().Be(RepositoryResultStatus.Conflict);
    }

    [Fact]
    public async Task UpdateWithImages_WhenTheObstacleIsHidden_ReturnsNotFoundAndLeavesItUnchanged()
    {
        // Arrange
        var factory = CreateSeededFactory(db =>
            db.TrailObstacles.Local.Single(o => o.Id == ObstacleId2).ModerationState = ModerationState.HiddenPendingReview);

        // Act
        var result = await BuildRepo(factory).UpdateTrailObstacleWithImagesAsync(
            EditOfObstacle2("Försöker kringgå", [], []), TestContext.Current.CancellationToken);

        // Assert
        result.Status.Should().Be(RepositoryResultStatus.NotFound);

        await using var context = await factory.CreateDbContextAsync(TestContext.Current.CancellationToken);
        var stored = await context.TrailObstacles.IgnoreQueryFilters().SingleAsync(o => o.Id == ObstacleId2, TestContext.Current.CancellationToken);
        stored.Description.Should().NotBe("Försöker kringgå");
    }
}
