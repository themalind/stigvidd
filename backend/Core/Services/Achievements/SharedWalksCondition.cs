// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Services.Achievements;

// keep-comment: at least TargetCount different hikes that others have shared completed
public sealed class SharedWalksCondition : IAchievementCondition
{
    public int TargetCount { get; }

    public SharedWalksCondition(int targetCount)
    {
        TargetCount = targetCount;
    }

    public AchievementProgress Progress(AchievementFacts facts)
    {
        return new AchievementProgress(facts.CompletedSharedHikeIds.Count, TargetCount);
    }

    public bool IsReachable(AchievementFacts facts)
    {
        return true;
    }
}
