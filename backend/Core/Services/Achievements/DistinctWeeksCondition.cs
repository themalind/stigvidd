// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using System.Globalization;

namespace Core.Services.Achievements;

// keep-comment: hikes in at least TargetWeeks different ISO weeks of local time, in total; a pause is never held against you
public sealed class DistinctWeeksCondition : HikeCondition
{
    public int TargetWeeks { get; }

    public DistinctWeeksCondition(int targetWeeks)
    {
        TargetWeeks = targetWeeks;
    }

    public override AchievementProgress Progress(IReadOnlyCollection<AchievementHikeFact> hikes)
    {
        var weeks = hikes
            .Select(HikeLocalTime.StartOf)
            .OfType<DateTime>()
            .Select(MondayOf)
            .Distinct()
            .ToList();

        return new AchievementProgress(weeks.Count, TargetWeeks, LatestWeek: weeks.Count > 0 ? weeks.Max() : null);
    }

    private static DateOnly MondayOf(DateTime start)
    {
        return DateOnly.FromDateTime(ISOWeek.ToDateTime(ISOWeek.GetYear(start), ISOWeek.GetWeekOfYear(start), DayOfWeek.Monday));
    }
}
