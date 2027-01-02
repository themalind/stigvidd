// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Services.Achievements;

// keep-comment: at least TargetCount different trails completed
public sealed class DistinctTrailsCondition : IAchievementCondition
{
    public int TargetCount { get; }

    public DistinctTrailsCondition(int targetCount)
    {
        TargetCount = targetCount;
    }

    public AchievementProgress Progress(AchievementFacts facts)
    {
        return new AchievementProgress(facts.CompletedTrailIds().Count, TargetCount);
    }

    // keep-comment: a completed trail counts even when it is no longer published
    public bool IsReachable(AchievementFacts facts)
    {
        return facts.Trails.Select(trail => trail.Id).Union(facts.CompletedTrailIds()).Count() >= TargetCount;
    }
}
