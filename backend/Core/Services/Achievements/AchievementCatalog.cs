// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Services.Achievements;

// keep-comment: every badge there is; the conditions live here, the texts in the app
public static class AchievementCatalog
{
    private const decimal JourneyKm = 2863m;

    // keep-comment: a hike shorter than this counts for km but not as a hike, so short saves cannot be farmed
    private const decimal CountedHikeMinKm = 0.5m;

    private static readonly int[] TotalDistanceLevelsKm = [1, 5, 10, 25, 50, 75, 100, 150, 250, 500, 750, 1000, 1500, 2000];
    private static readonly int[] LongestHikeLevelsKm = [1, 2, 3, 5, 7, 10, 15, 20, 25, 30, 40];
    private static readonly int[] HikeCountLevels = [1, 5, 10, 25, 50, 100, 250, 500];
    private static readonly int[] StartTimeLevels = [1, 10];
    private static readonly int[] WeekLevels = [4, 10, 26, 52];

    private static readonly TimeOnly MorningFrom = new(4, 0);
    private static readonly TimeOnly MorningTo = new(7, 0);
    private static readonly TimeOnly EveningFrom = new(20, 0);
    private static readonly TimeOnly Midnight = new(0, 0);

    public static IReadOnlyList<AchievementDefinition> All { get; } =
    [
        .. TotalDistanceLevelsKm.Select(km => new AchievementDefinition($"distance.total.{km}", "distance-total", new TotalKmCondition(km))),
        new AchievementDefinition("distance.journey", "distance-journey", new TotalKmCondition(JourneyKm)),
        .. LongestHikeLevelsKm.Select(km => new AchievementDefinition($"distance.longest.{km}", "distance-longest", new LongestHikeCondition(km))),
        .. HikeCountLevels.Select(n => new AchievementDefinition($"hikes.count.{n}", "hikes-count", new HikeCountCondition(n, CountedHikeMinKm))),
        .. StartTimeLevels.Select(n => new AchievementDefinition($"time.morning.{n}", "time-morning", new StartTimeCondition(MorningFrom, MorningTo, n), Secret: true)),
        .. StartTimeLevels.Select(n => new AchievementDefinition($"time.evening.{n}", "time-evening", new StartTimeCondition(EveningFrom, Midnight, n), Secret: true)),
        new AchievementDefinition("time.night", "time-night", new StartTimeCondition(Midnight, MorningFrom, 1), Secret: true),
        .. WeekLevels.Select(n => new AchievementDefinition($"weeks.{n}", "weeks", new DistinctWeeksCondition(n))),
        new AchievementDefinition("seasons.all", "seasons-all", new AllSeasonsCondition()),
        new AchievementDefinition("holiday.midsummer", "holiday-midsummer", new StartDayCondition(SwedishHolidays.IsMidsummer), Secret: true),
        new AchievementDefinition("holiday.christmas", "holiday-christmas", new StartDayCondition(SwedishHolidays.IsChristmas), Secret: true),
        new AchievementDefinition("holiday.newyear", "holiday-newyear", new StartDayCondition(SwedishHolidays.IsNewYear), Secret: true),
    ];
}
