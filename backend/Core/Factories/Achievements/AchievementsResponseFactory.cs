// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using WebDataContracts.ResponseModels.Achievement;

namespace Core.Factories.Achievements;

public class AchievementsResponseFactory
{
    public AchievementsResponse Create(IEnumerable<AchievementStatus> statuses, IReadOnlyCollection<AchievementHikeFact> hikes)
    {
        return new AchievementsResponse
        {
            Achievements = statuses.Select(Create).ToList(),
            TotalKm = TotalKmCondition.CountedKm(hikes),
            KmPerMonth = KmPerMonth(hikes),
        };
    }

    private static List<MonthKmResponse> KmPerMonth(IEnumerable<AchievementHikeFact> hikes)
    {
        return hikes
            .Where(h => h.CountedKm > 0)
            .GroupBy(h => new { h.LocalDate.Year, h.LocalDate.Month })
            .OrderBy(month => month.Key.Year)
            .ThenBy(month => month.Key.Month)
            .Select(month => new MonthKmResponse
            {
                Year = month.Key.Year,
                Month = month.Key.Month,
                Km = TotalKmCondition.CountedKm(month),
            })
            .ToList();
    }

    private static AchievementResponse Create(AchievementStatus status)
    {
        var unlocked = status.Unlocked;
        var hidden = status.Definition.Secret && unlocked is null;

        return new AchievementResponse
        {
            Key = status.Definition.Key,
            IconKey = status.Definition.IconKey,
            Secret = status.Definition.Secret,
            UnlockedAt = unlocked?.UnlockedAt,
            KmTotalAtUnlock = unlocked?.KmTotalAtUnlock,
            Backdated = unlocked?.Backdated ?? false,
            Progress = unlocked is null && !hidden && status.Progress is { } progress
                ? new AchievementProgressResponse
                {
                    Current = progress.Current,
                    Target = progress.Target,
                    Seasons = progress.Seasons?.ToList(),
                    LatestWeek = progress.LatestWeek,
                }
                : null,
            TargetKm = !hidden && status.Definition.Condition is TotalKmCondition total ? total.TargetKm : null,
        };
    }
}
