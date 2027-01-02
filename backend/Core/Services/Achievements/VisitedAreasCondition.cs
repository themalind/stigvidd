// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Services.Achievements;

// keep-comment: a completed trail in at least TargetCount different areas; a trail in several areas counts in each
public sealed class VisitedAreasCondition : IAchievementCondition
{
    public int TargetCount { get; }

    public VisitedAreasCondition(int targetCount)
    {
        TargetCount = targetCount;
    }

    public AchievementProgress Progress(AchievementFacts facts)
    {
        var completed = facts.CompletedTrailIds();
        var visited = facts.Areas.Where(area => area.Trails.Any(t => completed.Contains(t.Id))).Select(area => area.Name).ToList();

        return new AchievementProgress(visited.Count, TargetCount, Areas: visited);
    }

    public bool IsReachable(AchievementFacts facts)
    {
        return facts.Areas.Count(area => area.Trails.Count > 0) >= TargetCount;
    }
}
