// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Infrastructure.Enums;
using Microsoft.EntityFrameworkCore;
using System.Linq.Expressions;

namespace Core.Repositories.Reporting;

// Any exception goes on to the caller.
public class AdminDashboardRepository : IAdminDashboardRepository
{
    private readonly IDbContextFactory<StigViddDbContext> _contextFactory;

    public AdminDashboardRepository(IDbContextFactory<StigViddDbContext> contextFactory)
    {
        _contextFactory = contextFactory;
    }

    public async Task<AdminDashboardCounts> GetCountsAsync(DateTime since, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var userCount = await context.Users.CountAsync(ctoken);
        var newUsers = await context.Users.CountAsync(u => u.CreatedAt >= since, ctoken);
        var reviews = context.Reviews.IgnoreQueryFilters(["Moderation"]);
        var reviewCount = await reviews.CountAsync(ctoken);
        var newReviews = await reviews.CountAsync(r => r.CreatedAt >= since, ctoken);

        return new AdminDashboardCounts(userCount, newUsers, reviewCount, newReviews);
    }

    public async Task<AdminAttentionCounts> GetAttentionCountsAsync(CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var submissions = await context.HikeSubmissions.CountAsync(s => s.Status == HikeSubmissionStatus.Pending, ctoken);
        var reports = await context.ContentReports.CountAsync(r => r.Status == ReportStatus.Pending, ctoken);
        var failedMails = await context.OutboxEmails.CountAsync(m => m.Status == OutboxEmailStatus.Failed, ctoken);
        var imports = await context.TrailImportSessions.CountAsync(s => s.Status == ImportSessionStatus.AwaitingReview, ctoken);

        return new AdminAttentionCounts(submissions, reports, failedMails, imports);
    }

    public async Task<AdminAchievementCounts> GetAchievementCountsAsync(DateTime since, DateTime activeSince, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        var turnedOn = context.UserAchievementSettings.Where(s => s.Enabled);
        var activeWalkers = context.Hikes
            .Where(h => h.UserId != null && h.CreatedAt >= activeSince)
            .Select(h => h.UserId)
            .Distinct();

        var turnedOnCount = await turnedOn.CountAsync(ctoken);
        var newlyTurnedOn = await turnedOn.CountAsync(s => s.FirstEnabledAt >= since, ctoken);
        var activeCount = await activeWalkers.CountAsync(ctoken);
        var activeTurnedOn = await turnedOn.CountAsync(s => activeWalkers.Contains(s.UserId), ctoken);

        return new AdminAchievementCounts(turnedOnCount, newlyTurnedOn, activeCount, activeTurnedOn);
    }

    public async Task<IReadOnlyCollection<T>> GetLatestReviewsAsync<T>(
        int take, Expression<Func<Review, T>> selector, CancellationToken ctoken)
    {
        await using var context = await _contextFactory.CreateDbContextAsync(ctoken);

        return await context.Reviews
            .IgnoreQueryFilters(["Moderation"])
            .AsNoTracking()
            .OrderByDescending(r => r.CreatedAt)
            .ThenByDescending(r => r.Id)
            .Take(take)
            .Select(selector)
            .ToListAsync(ctoken);
    }
}
