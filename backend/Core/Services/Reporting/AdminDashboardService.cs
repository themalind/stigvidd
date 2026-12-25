// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Enums;
using WebDataContracts.ResponseModels.Admin;

namespace Core.Services.Reporting;

public class AdminDashboardService : IAdminDashboardService
{
    private const int LatestReviewCount = 5;
    private const int RecentDays = 7;
    private const int ActiveWalkerDays = 30;

    private readonly IAdminDashboardRepository _repository;

    public AdminDashboardService(IAdminDashboardRepository repository)
    {
        _repository = repository;
    }

    public async Task<Result<AdminDashboardResponse>> GetDashboardAsync(CancellationToken ctoken)
    {
        var counts = await _repository.GetCountsAsync(DateTime.UtcNow.AddDays(-RecentDays), ctoken);

        var achievements = await _repository.GetAchievementCountsAsync(
            DateTime.UtcNow.AddDays(-RecentDays), DateTime.UtcNow.AddDays(-ActiveWalkerDays), ctoken);

        var latest = await _repository.GetLatestReviewsAsync(
            LatestReviewCount,
            r => new AdminDashboardReviewResponse
            {
                Identifier = r.Identifier,
                TrailIdentifier = r.Trail!.Identifier,
                TrailName = r.Trail.Name,
                Rating = r.Rating,
                Text = r.TrailReview,
                AuthorNickName = r.User != null ? r.User.NickName : null,
                ImageCount = r.ReviewImages!.Count,
                IsHidden = r.ModerationState == ModerationState.HiddenPendingReview,
                CreatedAt = r.CreatedAt,
            },
            ctoken);

        return Result.Ok(new AdminDashboardResponse
        {
            UserCount = counts.UserCount,
            NewUsersLast7Days = counts.NewUsers,
            ReviewCount = counts.ReviewCount,
            ReviewsLast7Days = counts.NewReviews,
            AchievementsOn = achievements.TurnedOn,
            AchievementsTurnedOnLast7Days = achievements.NewlyTurnedOn,
            ActiveWalkersLast30Days = achievements.ActiveWalkers,
            ActiveWalkersWithAchievementsOn = achievements.ActiveWalkersTurnedOn,
            LatestReviews = latest,
        });
    }

    public async Task<Result<AdminAttentionResponse>> GetAttentionAsync(CancellationToken ctoken)
    {
        var counts = await _repository.GetAttentionCountsAsync(ctoken);

        return Result.Ok(new AdminAttentionResponse
        {
            PendingHikeSubmissions = counts.PendingHikeSubmissions,
            PendingReports = counts.PendingReports,
            FailedMails = counts.FailedMails,
            ImportsAwaitingReview = counts.ImportsAwaitingReview,
        });
    }
}
