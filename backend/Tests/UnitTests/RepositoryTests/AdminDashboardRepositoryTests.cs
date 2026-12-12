// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data.Entities;
using Infrastructure.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;

namespace UnitTests.RepositoryTests;

public class AdminDashboardRepositoryTests : TestBase
{
    private static readonly DateTime Since = new(2026, 10, 1, 0, 0, 0, DateTimeKind.Utc);

    private static void SeedDated(Infrastructure.Data.StigViddDbContext ctx)
    {
        foreach (var user in ctx.Users)
            user.CreatedAt = Since.AddYears(-1);
        foreach (var review in ctx.Reviews)
            review.CreatedAt = Since.AddYears(-1);

        ctx.Users.Add(new User { NickName = "Ny", Email = "ny@example.com", SubjectId = "sub-new", CreatedAt = Since.AddDays(1) });

        var trailId = ctx.Trails.First().Id;
        var userId = ctx.Users.First().Id;
        ctx.Reviews.Add(new Review { Identifier = "rev-newest", TrailId = trailId, UserId = userId, Rating = 5, CreatedAt = Since.AddDays(2) });
        ctx.Reviews.Add(new Review { Identifier = "rev-newer", TrailId = trailId, UserId = userId, Rating = 4, CreatedAt = Since.AddDays(1) });
    }

    [Fact]
    public async Task GetCounts_CountsEverythingAndWhatIsNewSinceTheCutoff()
    {
        // Arrange
        var factory = CreateSeededFactory(SeedDated);
        var repo = new AdminDashboardRepository(factory, NullLogger<AdminDashboardRepository>.Instance);
        int seededUsers, seededReviews;
        using (var ctx = await factory.CreateDbContextAsync(TestContext.Current.CancellationToken))
        {
            seededUsers = ctx.Users.Count();
            seededReviews = ctx.Reviews.IgnoreQueryFilters(["Moderation"]).Count();
        }

        // Act
        var result = await repo.GetCountsAsync(Since, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
        result.Value.Should().NotBeNull();
        result.Value.UserCount.Should().Be(seededUsers);
        result.Value.NewUsers.Should().Be(1);
        result.Value.ReviewCount.Should().Be(seededReviews);
        result.Value.NewReviews.Should().Be(2);
    }

    [Fact]
    public async Task GetCounts_IncludesHiddenReviews()
    {
        // Arrange
        var repo = new AdminDashboardRepository(CreateSeededFactory(ctx =>
        {
            SeedDated(ctx);
            ctx.Reviews.Add(new Review
            {
                Identifier = "rev-hidden",
                TrailId = ctx.Trails.First().Id,
                UserId = ctx.Users.First().Id,
                Rating = 1,
                CreatedAt = Since.AddDays(3),
                ModerationState = ModerationState.HiddenPendingReview,
            });
        }), NullLogger<AdminDashboardRepository>.Instance);

        // Act
        var result = await repo.GetCountsAsync(Since, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
        result.Value.Should().NotBeNull();
        result.Value.NewReviews.Should().Be(3);
    }

    [Fact]
    public async Task GetLatestReviews_ReturnsTheNewestFirstAndRespectsTake()
    {
        // Arrange
        var repo = new AdminDashboardRepository(CreateSeededFactory(SeedDated), NullLogger<AdminDashboardRepository>.Instance);

        // Act
        var result = await repo.GetLatestReviewsAsync(2, r => r.Identifier, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
        result.Value.Should().Equal("rev-newest", "rev-newer");
    }

    [Fact]
    public async Task GetLatestReviews_IncludesHiddenReviews()
    {
        // Arrange
        var repo = new AdminDashboardRepository(CreateSeededFactory(ctx =>
        {
            SeedDated(ctx);
            ctx.Reviews.Add(new Review
            {
                Identifier = "rev-hidden",
                TrailId = ctx.Trails.First().Id,
                UserId = ctx.Users.First().Id,
                Rating = 1,
                CreatedAt = Since.AddDays(3),
                ModerationState = ModerationState.HiddenPendingReview,
            });
        }), NullLogger<AdminDashboardRepository>.Instance);

        // Act
        var result = await repo.GetLatestReviewsAsync(1, r => r.Identifier, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
        result.Value.Should().Equal("rev-hidden");
    }

    [Fact]
    public async Task GetAttentionCounts_CountsOnlyWorkWaitingForAnAdmin()
    {
        // Arrange
        var factory = CreateSeededFactory();
        var repo = new AdminDashboardRepository(factory, NullLogger<AdminDashboardRepository>.Instance);
        var before = await repo.GetAttentionCountsAsync(TestContext.Current.CancellationToken);
        using (var ctx = await factory.CreateDbContextAsync(TestContext.Current.CancellationToken))
        {
            ctx.HikeSubmissions.AddRange(
                new HikeSubmission { Name = "Väntar", UserId = 1, ConsentTextId = 1, Status = HikeSubmissionStatus.Pending },
                new HikeSubmission { Name = "Klar", UserId = 1, ConsentTextId = 1, Status = HikeSubmissionStatus.Approved });
            ctx.ContentReports.AddRange(Report(ReportStatus.Pending), Report(ReportStatus.Dismissed));
            ctx.OutboxEmails.AddRange(Mail(OutboxEmailStatus.Failed), Mail(OutboxEmailStatus.Sent));
            ctx.TrailImportSessions.AddRange(Session(ImportSessionStatus.AwaitingReview), Session(ImportSessionStatus.Applied));
            await ctx.SaveChangesAsync(TestContext.Current.CancellationToken);
        }

        // Act
        var after = await repo.GetAttentionCountsAsync(TestContext.Current.CancellationToken);

        // Assert
        before.Value.Should().NotBeNull();
        after.IsSuccess.Should().BeTrue();
        after.Value.Should().Be(new AdminAttentionCounts(
            before.Value.PendingHikeSubmissions + 1,
            before.Value.PendingReports + 1,
            before.Value.FailedMails + 1,
            before.Value.ImportsAwaitingReview + 1));
    }

    [Fact]
    public async Task GetAchievementCounts_CountsWhoIsOn_WhoIsNew_AndEachActiveWalkerOnce()
    {
        // Arrange
        var repo = new AdminDashboardRepository(CreateSeededFactory(ctx =>
        {
            foreach (var hike in ctx.Hikes)
                hike.CreatedAt = Since.AddYears(-1);
            var users = ctx.Users.Select(u => u.Id).Take(3).ToList();
            users.Should().HaveCount(3);
            int newOn = users[0], oldOn = users[1], turnedOff = users[2];
            ctx.UserAchievementSettings.AddRange(
                new UserAchievementSettings { UserId = newOn, Enabled = true, FirstEnabledAt = Since.AddDays(1) },
                new UserAchievementSettings { UserId = oldOn, Enabled = true, FirstEnabledAt = Since.AddYears(-1) },
                new UserAchievementSettings { UserId = turnedOff, Enabled = false, FirstEnabledAt = Since.AddDays(1) });
            ctx.Hikes.AddRange(
                RecentHike(newOn), RecentHike(turnedOff), RecentHike(turnedOff), OldHike(oldOn));
        }), NullLogger<AdminDashboardRepository>.Instance);

        // Act
        var result = await repo.GetAchievementCountsAsync(Since, Since, TestContext.Current.CancellationToken);

        // Assert
        result.IsSuccess.Should().BeTrue();
        result.Value.Should().Be(new AdminAchievementCounts(TurnedOn: 2, NewlyTurnedOn: 1, ActiveWalkers: 2, ActiveWalkersTurnedOn: 1));
    }

    private static Hike RecentHike(int userId)
    {
        return new Hike { Name = "Ny tur", UserId = userId, GeoPath = Utilities.GeoPath(), CreatedAt = Since.AddDays(2) };
    }

    private static Hike OldHike(int userId)
    {
        return new Hike { Name = "Gammal tur", UserId = userId, GeoPath = Utilities.GeoPath(), CreatedAt = Since.AddDays(-2) };
    }

    private static ContentReport Report(ReportStatus status)
    {
        return new ContentReport
        {
            ContentType = ReportedContentType.Review,
            ContentId = 1,
            ContentIdentifier = "rev",
            Reason = ReportReason.Spam,
            Status = status,
        };
    }

    private static OutboxEmail Mail(OutboxEmailStatus status)
    {
        return new OutboxEmail { ToAddress = "a@example.com", Subject = "s", BodyHtml = "h", BodyText = "t", Status = status };
    }

    private static TrailImportSession Session(ImportSessionStatus status)
    {
        return new TrailImportSession { Source = "boras", FileName = "f.geojson", FileHash = "h", StoredPath = "p", Status = status };
    }
}
