// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Services.Achievements;

// keep-comment: at least TargetCount different published walks by others completed
public sealed class CompletedWalksCondition : IAchievementCondition
{
    public int TargetCount { get; }

    public CompletedWalksCondition(int targetCount)
    {
        TargetCount = targetCount;
    }

    public AchievementProgress Progress(AchievementFacts facts)
    {
        return new AchievementProgress(facts.CompletedWalksOfOthers().Count(), TargetCount);
    }

    public bool IsReachable(AchievementFacts facts)
    {
        return facts.WalksOfOthers().Count() >= TargetCount;
    }
}
