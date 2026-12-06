// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using WebDataContracts.ResponseModels.Achievement;

namespace Core.Interfaces.Services.Achievements;

public interface IAchievementAdminService
{
    Task<Result<AdminUserAchievementsResponse>> GetAsync(string userIdentifier, CancellationToken ctoken);

    // keep-comment: the same evaluation a saved hike runs; what it adds is Backdated, since nothing was just walked
    Task<Result<AdminUserAchievementsResponse>> RecalculateAsync(string userIdentifier, CancellationToken ctoken);
}
