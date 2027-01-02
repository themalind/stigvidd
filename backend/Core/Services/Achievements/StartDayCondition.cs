// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Services.Achievements;

// keep-comment: a hike started on a local day isDay accepts, such as a holiday in SwedishHolidays
public sealed class StartDayCondition : HikeCondition
{
    private readonly Func<DateOnly, bool> _isDay;

    public StartDayCondition(Func<DateOnly, bool> isDay)
    {
        _isDay = isDay;
    }

    public override AchievementProgress Progress(IReadOnlyCollection<AchievementHikeFact> hikes)
    {
        var onTheDay = hikes.Any(h => HikeLocalTime.StartOf(h) is { } start && _isDay(DateOnly.FromDateTime(start)));

        return new AchievementProgress(onTheDay ? 1 : 0, 1);
    }
}
