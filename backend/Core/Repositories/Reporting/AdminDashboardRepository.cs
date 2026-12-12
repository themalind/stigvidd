// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Infrastructure.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using System.Linq.Expressions;

namespace Core.Repositories.Reporting;

public class AdminDashboardRepository : IAdminDashboardRepository
{
    private readonly IDbContextFactory<StigViddDbContext> _context;
    private readonly ILogger<AdminDashboardRepository> _logger;

    public AdminDashboardRepository(IDbContextFactory<StigViddDbContext> context, ILogger<AdminDashboardRepository> logger)
    {
        _context = context;
        _logger = logger;
    }

    public async Task<RepositoryResult<AdminDashboardCounts>> GetCountsAsync(DateTime since, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            var userCount = await context.Users.CountAsync(ctoken);
            var newUsers = await context.Users.CountAsync(u => u.CreatedAt >= since, ctoken);
            var reviews = context.Reviews.IgnoreQueryFilters(["Moderation"]);
            var reviewCount = await reviews.CountAsync(ctoken);
            var newReviews = await reviews.CountAsync(r => r.CreatedAt >= since, ctoken);

            return RepositoryResult<AdminDashboardCounts>.Success(
                new AdminDashboardCounts(userCount, newUsers, reviewCount, newReviews));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "AdminDashboardRepository: GetCountsAsync -> Something went wrong when counting users and reviews.");
            return RepositoryResult<AdminDashboardCounts>.Error();
        }
    }

    public async Task<RepositoryResult<AdminAttentionCounts>> GetAttentionCountsAsync(CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            var submissions = await context.HikeSubmissions.CountAsync(s => s.Status == HikeSubmissionStatus.Pending, ctoken);
            var reports = await context.ContentReports.CountAsync(r => r.Status == ReportStatus.Pending, ctoken);
            var failedMails = await context.OutboxEmails.CountAsync(m => m.Status == OutboxEmailStatus.Failed, ctoken);
            var imports = await context.TrailImportSessions.CountAsync(s => s.Status == ImportSessionStatus.AwaitingReview, ctoken);

            return RepositoryResult<AdminAttentionCounts>.Success(
                new AdminAttentionCounts(submissions, reports, failedMails, imports));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "AdminDashboardRepository: GetAttentionCountsAsync -> Something went wrong when counting work waiting for an admin.");
            return RepositoryResult<AdminAttentionCounts>.Error();
        }
    }

    public async Task<RepositoryResult<AdminAchievementCounts>> GetAchievementCountsAsync(
        DateTime since, DateTime activeSince, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            var turnedOn = context.UserAchievementSettings.Where(s => s.Enabled);
            var activeWalkers = context.Hikes
                .Where(h => h.UserId != null && h.CreatedAt >= activeSince)
                .Select(h => h.UserId)
                .Distinct();

            var turnedOnCount = await turnedOn.CountAsync(ctoken);
            var newlyTurnedOn = await turnedOn.CountAsync(s => s.FirstEnabledAt >= since, ctoken);
            var activeCount = await activeWalkers.CountAsync(ctoken);
            var activeTurnedOn = await turnedOn.CountAsync(s => activeWalkers.Contains(s.UserId), ctoken);

            return RepositoryResult<AdminAchievementCounts>.Success(
                new AdminAchievementCounts(turnedOnCount, newlyTurnedOn, activeCount, activeTurnedOn));
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "AdminDashboardRepository: GetAchievementCountsAsync -> Something went wrong when counting who has achievements on.");
            return RepositoryResult<AdminAchievementCounts>.Error();
        }
    }

    public async Task<RepositoryResult<IReadOnlyCollection<T>>> GetLatestReviewsAsync<T>(
        int take, Expression<Func<Review, T>> selector, CancellationToken ctoken)
    {
        try
        {
            using var context = await _context.CreateDbContextAsync(ctoken);

            var reviews = await context.Reviews
                .IgnoreQueryFilters(["Moderation"])
                .AsNoTracking()
                .OrderByDescending(r => r.CreatedAt)
                .ThenByDescending(r => r.Id)
                .Take(take)
                .Select(selector)
                .ToListAsync(ctoken);

            return RepositoryResult<IReadOnlyCollection<T>>.Success(reviews);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "AdminDashboardRepository: GetLatestReviewsAsync -> Something went wrong when fetching the latest reviews.");
            return RepositoryResult<IReadOnlyCollection<T>>.Error();
        }
    }
}
