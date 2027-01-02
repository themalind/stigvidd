// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Services.Achievements;

// keep-comment: others have completed one's published walks at least TargetCount times, each person once per walk
public sealed class WalkedByOthersCondition : IAchievementCondition
{
    public int TargetCount { get; }

    public WalkedByOthersCondition(int targetCount)
    {
        TargetCount = targetCount;
    }

    public AchievementProgress Progress(AchievementFacts facts)
    {
        return new AchievementProgress(facts.OwnWalks().Sum(walk => walk.WalkedByOthers), TargetCount);
    }

    public bool IsReachable(AchievementFacts facts)
    {
        return true;
    }
}
