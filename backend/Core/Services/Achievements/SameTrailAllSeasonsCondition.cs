// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Services.Achievements;

// keep-comment: one and the same trail completed in each of the four seasons, in any years
public sealed class SameTrailAllSeasonsCondition : IAchievementCondition
{
    public AchievementProgress Progress(AchievementFacts facts)
    {
        var seasons = facts.LapsPerTrail()
            .Select(laps => SeasonCalendar.SeasonsOf(laps.Select(c => c.LocalDate)))
            .MaxBy(walked => walked.Count) ?? [];

        return new AchievementProgress(seasons.Count, SeasonCalendar.SeasonCount, seasons);
    }

    public bool IsReachable(AchievementFacts facts)
    {
        return facts.Trails.Count > 0;
    }
}
