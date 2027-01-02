// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Services.Achievements;

// keep-comment: one and the same trail completed at least TargetCount times
public sealed class SameTrailCondition : IAchievementCondition
{
    public int TargetCount { get; }

    public SameTrailCondition(int targetCount)
    {
        TargetCount = targetCount;
    }

    public AchievementProgress Progress(AchievementFacts facts)
    {
        var most = facts.LapsPerTrail().Select(laps => laps.Count()).DefaultIfEmpty(0).Max();

        return new AchievementProgress(most, TargetCount);
    }

    public bool IsReachable(AchievementFacts facts)
    {
        return facts.Trails.Count > 0;
    }
}
