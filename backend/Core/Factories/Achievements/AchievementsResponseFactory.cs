// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using WebDataContracts.ResponseModels.Achievement;

namespace Core.Factories.Achievements;

public class AchievementsResponseFactory
{
    public AchievementsResponse Create(IEnumerable<AchievementStatus> statuses, bool showSecret, decimal totalKm)
    {
        return new AchievementsResponse
        {
            Achievements = statuses.Select(status => Create(status, showSecret)).ToList(),
            TotalKm = totalKm,
        };
    }

    private static AchievementResponse Create(AchievementStatus status, bool showSecret)
    {
        var unlocked = status.Unlocked;
        var hidden = status.Definition.Secret && unlocked is null && !showSecret;

        return new AchievementResponse
        {
            Key = status.Definition.Key,
            IconKey = status.Definition.IconKey,
            Secret = status.Definition.Secret,
            UnlockedAt = unlocked?.UnlockedAt,
            KmTotalAtUnlock = unlocked?.KmTotalAtUnlock,
            Backdated = unlocked?.Backdated ?? false,
            Progress = unlocked is null && !hidden && status.Progress is { } progress
                ? new AchievementProgressResponse { Current = progress.Current, Target = progress.Target }
                : null,
            TargetKm = !hidden && status.Definition.Condition is TotalKmCondition total ? total.TargetKm : null,
        };
    }
}
