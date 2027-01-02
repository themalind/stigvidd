// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Services.Achievements;

// keep-comment: completed walks published by at least TargetCount different people; a deleted account is not counted
public sealed class WalkAuthorsCondition : IAchievementCondition
{
    public int TargetCount { get; }

    public WalkAuthorsCondition(int targetCount)
    {
        TargetCount = targetCount;
    }

    public AchievementProgress Progress(AchievementFacts facts)
    {
        return new AchievementProgress(Authors(facts.CompletedWalksOfOthers()), TargetCount);
    }

    public bool IsReachable(AchievementFacts facts)
    {
        return Authors(facts.WalksOfOthers()) >= TargetCount;
    }

    private static int Authors(IEnumerable<PublishedWalkFact> walks)
    {
        return walks.Select(walk => walk.AuthorId).OfType<int>().Distinct().Count();
    }
}
