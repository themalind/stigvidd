// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Services.Achievements;

// keep-comment: a condition on the saved hikes alone, which anyone can reach whatever trails there are
public abstract class HikeCondition : IAchievementCondition
{
    public AchievementProgress Progress(AchievementFacts facts)
    {
        return Progress(facts.Hikes);
    }

    public bool IsReachable(AchievementFacts facts)
    {
        return true;
    }

    public abstract AchievementProgress Progress(IReadOnlyCollection<AchievementHikeFact> hikes);
}
