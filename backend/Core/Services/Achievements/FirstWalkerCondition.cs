// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Services.Achievements;

// keep-comment: the first to complete someone else's published walk
public sealed class FirstWalkerCondition : IAchievementCondition
{
    public AchievementProgress Progress(AchievementFacts facts)
    {
        return new AchievementProgress(facts.WalksOfOthers().Any(walk => walk.FirstWalkerId == facts.UserId) ? 1 : 0, 1);
    }

    public bool IsReachable(AchievementFacts facts)
    {
        return true;
    }
}
