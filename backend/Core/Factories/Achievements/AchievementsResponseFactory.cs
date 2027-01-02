// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using WebDataContracts.ResponseModels.Achievement;

namespace Core.Factories.Achievements;

public class AchievementsResponseFactory
{
    public AchievementsResponse Create(IEnumerable<AchievementStatus> statuses, AchievementFacts facts)
    {
        return new AchievementsResponse
        {
            Achievements = statuses.Select(status => Create(status, facts)).ToList(),
            TotalKm = TotalKmCondition.CountedKm(facts.Hikes),
            KmPerMonth = KmPerMonth(facts.Hikes),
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

    private static AchievementResponse Create(AchievementStatus status, AchievementFacts facts)
    {
        var unlocked = status.Unlocked;
        var hidden = status.Definition.Secret && unlocked is null;

        return new AchievementResponse
        {
            Key = status.Definition.Key,
            IconKey = status.Definition.IconKey,
            Secret = status.Definition.Secret,
            TitleKey = hidden ? null : AchievementTitles.KeyFor(status.Definition.Key),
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
                    Areas = progress.Areas?.ToList(),
                }
                : null,
            TargetKm = !hidden && status.Definition.Condition is TotalKmCondition total ? total.TargetKm : null,
            Area = !hidden && status.Definition.Condition is WholeAreaCondition whole
                ? new AchievementAreaResponse { Name = whole.Area.Name, Trails = Create(whole.Area.Trails, facts.CompletedTrailIds()) }
                : null,
            BoxTrails = !hidden && status.Definition.Condition is OneHikeBoxCondition box
                ? Create(box.Trails(facts), box.Laps(facts).Select(lap => lap.TrailId).OfType<int>().ToHashSet())
                : null,
            SharedHikes = status.Definition.Condition is SharedWalksCondition ? SharedHikes(facts) : null,
        };
    }

    private static List<AchievementTrailResponse> SharedHikes(AchievementFacts facts)
    {
        return facts.SharedWalks
            .Select(hike => new AchievementTrailResponse
            {
                Identifier = hike.Identifier,
                Name = hike.Name,
                LengthKm = hike.LengthKm,
                Completed = facts.CompletedSharedHikeIds.Contains(hike.HikeId),
            })
            .ToList();
    }

    private static List<AchievementTrailResponse> Create(IEnumerable<TrailFact> trails, IReadOnlySet<int> completed)
    {
        return trails
            .Select(trail => new AchievementTrailResponse
            {
                Identifier = trail.Identifier,
                Name = trail.Name,
                LengthKm = trail.LengthKm,
                Completed = completed.Contains(trail.Id),
            })
            .ToList();
    }
}
