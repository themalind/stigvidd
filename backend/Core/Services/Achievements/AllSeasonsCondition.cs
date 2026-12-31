// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using WebDataContracts.Enums;

namespace Core.Services.Achievements;

// keep-comment: a hike in each of winter (Dec–Feb), spring, summer and autumn, in any years
public sealed class AllSeasonsCondition : IAchievementCondition
{
    private static readonly int SeasonCount = Enum.GetValues<Season>().Length;

    public AchievementProgress Progress(IReadOnlyCollection<AchievementHikeFact> hikes)
    {
        var seasons = hikes
            .Select(HikeLocalTime.StartOf)
            .OfType<DateTime>()
            .Select(SeasonOf)
            .Distinct()
            .Order()
            .ToList();

        return new AchievementProgress(seasons.Count, SeasonCount, seasons);
    }

    private static Season SeasonOf(DateTime start)
    {
        return (Season)(start.Month % 12 / 3);
    }
}
