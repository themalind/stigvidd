// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Services.Achievements;

// keep-comment: a hike in each of the four seasons, in any years
public sealed class AllSeasonsCondition : HikeCondition
{
    public override AchievementProgress Progress(IReadOnlyCollection<AchievementHikeFact> hikes)
    {
        var seasons = SeasonCalendar.SeasonsOf(hikes
            .Select(HikeLocalTime.StartOf)
            .OfType<DateTime>()
            .Select(DateOnly.FromDateTime));

        return new AchievementProgress(seasons.Count, SeasonCalendar.SeasonCount, seasons);
    }
}
