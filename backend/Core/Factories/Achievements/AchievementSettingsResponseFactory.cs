// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;
using WebDataContracts.ResponseModels.Achievement;

namespace Core.Factories.Achievements;

public class AchievementSettingsResponseFactory
{
    // keep-comment: no settings row means achievements were never turned on
    public AchievementSettingsResponse Create(UserAchievementSettings? settings)
    {
        return new AchievementSettingsResponse
        {
            Enabled = settings?.Enabled ?? false,
            SelectedTitleKey = settings?.SelectedTitleKey,
            ShowTitleToFriends = settings?.ShowTitleToFriends ?? false,
        };
    }
}
