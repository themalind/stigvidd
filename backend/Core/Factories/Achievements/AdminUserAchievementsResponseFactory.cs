// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;
using WebDataContracts.ResponseModels.Achievement;

namespace Core.Factories.Achievements;

public class AdminUserAchievementsResponseFactory
{
    public AdminUserAchievementsResponse Create(UserAchievementSettings? settings, IEnumerable<UserAchievement> achievements)
    {
        return new AdminUserAchievementsResponse
        {
            Enabled = settings?.Enabled ?? false,
            Achievements = achievements
                .Select(a => new AdminUserAchievementResponse
                {
                    Key = a.Key,
                    UnlockedAt = a.UnlockedAt,
                    KmTotalAtUnlock = a.KmTotalAtUnlock,
                    SeenAt = a.SeenAt,
                    Backdated = a.Backdated,
                })
                .ToList(),
        };
    }
}
