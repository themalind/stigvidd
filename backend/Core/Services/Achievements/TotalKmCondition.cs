// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Services.Achievements;

// keep-comment: at least TargetKm counted km in total, repeats included
public sealed class TotalKmCondition : IAchievementCondition
{
    public decimal TargetKm { get; }

    public TotalKmCondition(decimal targetKm)
    {
        TargetKm = targetKm;
    }

    public AchievementProgress Progress(IReadOnlyCollection<AchievementHikeFact> hikes)
    {
        return new AchievementProgress(CountedKm(hikes), TargetKm);
    }

    public static decimal CountedKm(IEnumerable<AchievementHikeFact> hikes)
    {
        return hikes.Sum(h => h.CountedKm);
    }
}
