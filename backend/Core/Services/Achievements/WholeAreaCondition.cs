// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Services.Achievements;

// keep-comment: every trail in the area completed; an area without trails is never reached
public sealed class WholeAreaCondition : IAchievementCondition
{
    public AreaFact Area { get; }

    public WholeAreaCondition(AreaFact area)
    {
        Area = area;
    }

    public AchievementProgress Progress(AchievementFacts facts)
    {
        var completed = facts.CompletedTrailIds();

        return new AchievementProgress(Area.Trails.Count(t => completed.Contains(t.Id)), Area.Trails.Count);
    }

    public bool IsReachable(AchievementFacts facts)
    {
        return Area.Trails.Count > 0;
    }
}
