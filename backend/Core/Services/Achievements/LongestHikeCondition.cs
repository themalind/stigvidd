// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Services.Achievements;

// keep-comment: one hike of at least TargetKm counted km
public sealed class LongestHikeCondition : HikeCondition
{
    public decimal TargetKm { get; }

    public LongestHikeCondition(decimal targetKm)
    {
        TargetKm = targetKm;
    }

    public override AchievementProgress Progress(IReadOnlyCollection<AchievementHikeFact> hikes)
    {
        var longest = hikes.Count == 0 ? 0m : hikes.Max(h => h.CountedKm);

        return new AchievementProgress(longest, TargetKm);
    }
}
