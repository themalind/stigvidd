// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;

namespace Core.Services.Achievements;

// keep-comment: the one code path from a user's facts to new badges, for turning on, a saved hike and the daily or an admin's recount
public static class AchievementEvaluator
{
    public static IReadOnlyList<UserAchievement> NewlyUnlocked(
        IEnumerable<AchievementDefinition> catalog,
        AchievementFacts facts,
        IReadOnlySet<string> unlockedKeys,
        int userId,
        DateTime now,
        bool backdated)
    {
        var kmTotal = TotalKmCondition.CountedKm(facts.Hikes);

        return catalog
            .Where(definition => !unlockedKeys.Contains(definition.Key) && definition.Condition.Progress(facts).Reached)
            .Select(definition => new UserAchievement
            {
                UserId = userId,
                Key = definition.Key,
                UnlockedAt = now,
                KmTotalAtUnlock = kmTotal,
                Backdated = backdated,
            })
            .ToList();
    }
}
