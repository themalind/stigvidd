// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Services.Achievements;

// keep-comment: at least TargetCount walks of one's own published
public sealed class PublishedWalksCondition : IAchievementCondition
{
    public int TargetCount { get; }

    public PublishedWalksCondition(int targetCount)
    {
        TargetCount = targetCount;
    }

    public AchievementProgress Progress(AchievementFacts facts)
    {
        return new AchievementProgress(facts.OwnWalks().Count(), TargetCount);
    }

    public bool IsReachable(AchievementFacts facts)
    {
        return true;
    }
}
