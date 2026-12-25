// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;
using System.Linq.Expressions;

namespace Core.Interfaces.Repositories.Reporting;

public interface IAdminDashboardRepository
{
    Task<AdminDashboardCounts> GetCountsAsync(DateTime since, CancellationToken ctoken);
    Task<AdminAttentionCounts> GetAttentionCountsAsync(CancellationToken ctoken);
    Task<AdminAchievementCounts> GetAchievementCountsAsync(DateTime since, DateTime activeSince, CancellationToken ctoken);
    Task<IReadOnlyCollection<T>> GetLatestReviewsAsync<T>(int take, Expression<Func<Review, T>> selector, CancellationToken ctoken);
}
