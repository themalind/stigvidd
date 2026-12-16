// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;
using Infrastructure.Data.Entities;
using Infrastructure.Enums;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using System.Linq.Expressions;

namespace Core.Repositories.Reporting;

public class AdminDashboardRepository : RepositoryBase, IAdminDashboardRepository
{
    public AdminDashboardRepository(IDbContextFactory<StigViddDbContext> context, ILogger<AdminDashboardRepository> logger)
        : base(context, logger)
    {
    }

    public Task<RepositoryResult<AdminDashboardCounts>> GetCountsAsync(DateTime since, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var userCount = await context.Users.CountAsync(ctoken);
            var newUsers = await context.Users.CountAsync(u => u.CreatedAt >= since, ctoken);
            var reviews = context.Reviews.IgnoreQueryFilters(["Moderation"]);
            var reviewCount = await reviews.CountAsync(ctoken);
            var newReviews = await reviews.CountAsync(r => r.CreatedAt >= since, ctoken);

            return RepositoryResult<AdminDashboardCounts>.Success(
                new AdminDashboardCounts(userCount, newUsers, reviewCount, newReviews));
        }, ctoken);
    }

    public Task<RepositoryResult<AdminAttentionCounts>> GetAttentionCountsAsync(CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var submissions = await context.HikeSubmissions.CountAsync(s => s.Status == HikeSubmissionStatus.Pending, ctoken);
            var reports = await context.ContentReports.CountAsync(r => r.Status == ReportStatus.Pending, ctoken);
            var failedMails = await context.OutboxEmails.CountAsync(m => m.Status == OutboxEmailStatus.Failed, ctoken);
            var imports = await context.TrailImportSessions.CountAsync(s => s.Status == ImportSessionStatus.AwaitingReview, ctoken);

            return RepositoryResult<AdminAttentionCounts>.Success(
                new AdminAttentionCounts(submissions, reports, failedMails, imports));
        }, ctoken);
    }

    public Task<RepositoryResult<IReadOnlyCollection<T>>> GetLatestReviewsAsync<T>(
        int take, Expression<Func<Review, T>> selector, CancellationToken ctoken)
    {
        return QueryAsync(async context =>
        {
            var reviews = await context.Reviews
                .IgnoreQueryFilters(["Moderation"])
                .AsNoTracking()
                .OrderByDescending(r => r.CreatedAt)
                .ThenByDescending(r => r.Id)
                .Take(take)
                .Select(selector)
                .ToListAsync(ctoken);

            return RepositoryResult<IReadOnlyCollection<T>>.Success(reviews);
        }, ctoken);
    }
}
