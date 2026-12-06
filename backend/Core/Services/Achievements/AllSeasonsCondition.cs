// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Services.Achievements;

// keep-comment: a hike in each of winter (Dec–Feb), spring, summer and autumn, in any years
public sealed class AllSeasonsCondition : IAchievementCondition
{
    private const int SeasonCount = 4;

    public AchievementProgress Progress(IReadOnlyCollection<AchievementHikeFact> hikes)
    {
        var seasons = hikes
            .Select(HikeLocalTime.StartOf)
            .OfType<DateTime>()
            .Select(start => start.Month % 12 / 3)
            .Distinct()
            .Count();

        return new AchievementProgress(seasons, SeasonCount);
    }
}
