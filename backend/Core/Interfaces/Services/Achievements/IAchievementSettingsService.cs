// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using WebDataContracts.RequestModels.Achievement;
using WebDataContracts.ResponseModels.Achievement;

namespace Core.Interfaces.Services.Achievements;

public interface IAchievementSettingsService
{
    Task<Result<AchievementSettingsResponse>> GetAsync(string userIdentifier, CancellationToken ctoken);
    Task<Result<AchievementSettingsResponse>> UpdateAsync(string userIdentifier, UpdateAchievementSettingsRequest request, CancellationToken ctoken);
    Task<Result<AchievementSettingsResponse>> ChooseTitleAsync(string userIdentifier, ChooseAchievementTitleRequest request, CancellationToken ctoken);
    Task<Result<AchievementSettingsResponse>> ShowTitleToFriendsAsync(string userIdentifier, ShowAchievementTitleRequest request, CancellationToken ctoken);
    Task<Result> DeleteAllAsync(string userIdentifier, CancellationToken ctoken);
}
