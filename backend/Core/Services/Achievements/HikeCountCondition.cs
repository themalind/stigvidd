// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Services.Achievements;

// keep-comment: at least TargetCount hikes of MinKm counted km or more, so short saves cannot be farmed
public sealed class HikeCountCondition : HikeCondition
{
    public int TargetCount { get; }
    public decimal MinKm { get; }

    public HikeCountCondition(int targetCount, decimal minKm)
    {
        TargetCount = targetCount;
        MinKm = minKm;
    }

    public override AchievementProgress Progress(IReadOnlyCollection<AchievementHikeFact> hikes)
    {
        return new AchievementProgress(hikes.Count(h => h.CountedKm >= MinKm), TargetCount);
    }
}
