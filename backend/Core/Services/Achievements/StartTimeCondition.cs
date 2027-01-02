// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Services.Achievements;

// keep-comment: at least TargetCount hikes started from From up to, not including, To in local time; the window may pass midnight
public sealed class StartTimeCondition : HikeCondition
{
    public TimeOnly From { get; }
    public TimeOnly To { get; }
    public int TargetCount { get; }

    public StartTimeCondition(TimeOnly from, TimeOnly to, int targetCount)
    {
        From = from;
        To = to;
        TargetCount = targetCount;
    }

    public override AchievementProgress Progress(IReadOnlyCollection<AchievementHikeFact> hikes)
    {
        var started = hikes.Count(h => HikeLocalTime.StartOf(h) is { } start && TimeOnly.FromDateTime(start).IsBetween(From, To));

        return new AchievementProgress(started, TargetCount);
    }
}
