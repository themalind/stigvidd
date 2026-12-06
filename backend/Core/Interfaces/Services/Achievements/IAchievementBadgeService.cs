// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using WebDataContracts.RequestModels.Achievement;
using WebDataContracts.ResponseModels.Achievement;

namespace Core.Interfaces.Services.Achievements;

// keep-comment: the user's own badges; with achievements off every list is empty
public interface IAchievementBadgeService
{
    Task<Result<AchievementsResponse>> GetAsync(string userIdentifier, CancellationToken ctoken);

    // keep-comment: unlocked badges the app has not shown yet, oldest first
    Task<Result<AchievementsResponse>> GetUnseenAsync(string userIdentifier, CancellationToken ctoken);
    Task<Result> MarkSeenAsync(string userIdentifier, MarkAchievementsSeenRequest request, CancellationToken ctoken);
}
