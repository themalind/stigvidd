// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data.Entities;
using Moq;
using System.Linq.Expressions;
using WebDataContracts.ResponseModels.Admin;

namespace UnitTests.ServiceTests;

public class AdminDashboardServiceTests
{
    [Fact]
    public async Task GetAttentionAsync_ReturnsEachCountInItsOwnField()
    {
        // Arrange
        var repo = new Mock<IAdminDashboardRepository>();
        repo.Setup(r => r.GetAttentionCountsAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<AdminAttentionCounts>.Success(new AdminAttentionCounts(1, 2, 3, 4)));

        // Act
        var result = await new AdminDashboardService(repo.Object).GetAttentionAsync(TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        result.Value.Should().NotBeNull();
        result.Value.PendingHikeSubmissions.Should().Be(1);
        result.Value.PendingReports.Should().Be(2);
        result.Value.FailedMails.Should().Be(3);
        result.Value.ImportsAwaitingReview.Should().Be(4);
    }

    [Fact]
    public async Task GetAttentionAsync_WhenCountingFails_Returns500()
    {
        // Arrange
        var repo = new Mock<IAdminDashboardRepository>();
        repo.Setup(r => r.GetAttentionCountsAsync(It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<AdminAttentionCounts>.Error());

        // Act
        var result = await new AdminDashboardService(repo.Object).GetAttentionAsync(TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(500);
    }

    private static Mock<IAdminDashboardRepository> DashboardRepo(RepositoryResult<AdminAchievementCounts> achievements)
    {
        var repo = new Mock<IAdminDashboardRepository>();
        repo.Setup(r => r.GetCountsAsync(It.IsAny<DateTime>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<AdminDashboardCounts>.Success(new AdminDashboardCounts(10, 1, 20, 2)));
        repo.Setup(r => r.GetAchievementCountsAsync(It.IsAny<DateTime>(), It.IsAny<DateTime>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(achievements);
        repo.Setup(r => r.GetLatestReviewsAsync(
                It.IsAny<int>(), It.IsAny<Expression<Func<Review, AdminDashboardReviewResponse>>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(RepositoryResult<IReadOnlyCollection<AdminDashboardReviewResponse>>.Success([]));
        return repo;
    }

    [Fact]
    public async Task GetDashboardAsync_CarriesTheAchievementCounts_NewOnesFromTheLastWeekAndActiveWalkersFromTheLastMonth()
    {
        // Arrange
        var repo = DashboardRepo(RepositoryResult<AdminAchievementCounts>.Success(new AdminAchievementCounts(42, 5, 30, 12)));
        var before = DateTime.UtcNow;

        // Act
        var result = await new AdminDashboardService(repo.Object).GetDashboardAsync(TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeTrue();
        result.Value.Should().NotBeNull();
        result.Value.AchievementsOn.Should().Be(42);
        result.Value.AchievementsTurnedOnLast7Days.Should().Be(5);
        result.Value.ActiveWalkersLast30Days.Should().Be(30);
        result.Value.ActiveWalkersWithAchievementsOn.Should().Be(12);
        repo.Verify(r => r.GetAchievementCountsAsync(
            It.Is<DateTime>(since => since >= before.AddDays(-7).AddMinutes(-1) && since <= before.AddDays(-7).AddMinutes(1)),
            It.Is<DateTime>(active => active >= before.AddDays(-30).AddMinutes(-1) && active <= before.AddDays(-30).AddMinutes(1)),
            It.IsAny<CancellationToken>()));
    }

    [Fact]
    public async Task GetDashboardAsync_WhenTheAchievementCountsFail_Returns500()
    {
        // Arrange
        var repo = DashboardRepo(RepositoryResult<AdminAchievementCounts>.Error());

        // Act
        var result = await new AdminDashboardService(repo.Object).GetDashboardAsync(TestContext.Current.CancellationToken);

        // Assert
        result.Success.Should().BeFalse();
        result.Message.Should().NotBeNull();
        result.Message.StatusCode.Should().Be(500);
    }
}
