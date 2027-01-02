// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Enums;

namespace Core.Services.Achievements;

// keep-comment: every badge there is; the conditions live here, the texts in the app
public static class AchievementCatalog
{
    // keep-comment: followed by the area's id
    public const string AreaKeyPrefix = "area.complete.";

    private const decimal JourneyKm = 2863m;

    // keep-comment: a hike shorter than this counts for km but not as a hike, so short saves cannot be farmed
    private const decimal CountedHikeMinKm = 0.5m;
    private const decimal ExtremeKm = 30m;

    private static readonly int[] TotalDistanceLevelsKm = [1, 5, 10, 25, 50, 75, 100, 150, 250, 500, 750, 1000, 1500, 2000];
    private static readonly int[] LongestHikeLevelsKm = [1, 2, 3, 5, 7, 10, 15, 20, 25, 30, 40];
    private static readonly int[] HikeCountLevels = [1, 5, 10, 25, 50, 100, 250, 500];
    private static readonly int[] StartTimeLevels = [1, 10];
    private static readonly int[] WeekLevels = [4, 10, 26, 52];
    private static readonly int[] DistinctTrailLevels = [1, 3, 5, 10, 25, 50, 100];
    private static readonly int[] SameTrailLevels = [3, 10, 25];
    private static readonly int[] VisitedAreaLevels = [3, 5, 10, 20];
    private static readonly int[] WalkLevels = [1, 3, 10];
    private static readonly int[] WalkedByOthersLevels = [1, 10, 20, 30, 50, 100];

    private const int WalkAuthors = 5;
    private const int LocalWalks = 3;
    private const double LocalWalksMaxMetres = 5000;

    private static readonly (string Name, Classification Classification)[] Difficulties =
    [
        ("easy", Classification.Easy),
        ("medium", Classification.Medium),
        ("hard", Classification.Hard),
    ];

    private static readonly (string Name, decimal FromKm, decimal? BelowKm)[] Lengths =
    [
        ("short", 0m, 5m),
        ("mid", 5m, 10m),
        ("long", 10m, 15m),
        ("xlong", 15m, 20m),
        ("xxlong", 20m, ExtremeKm),
    ];

    private static readonly TimeOnly MorningFrom = new(4, 0);
    private static readonly TimeOnly MorningTo = new(7, 0);
    private static readonly TimeOnly EveningFrom = new(20, 0);
    private static readonly TimeOnly Midnight = new(0, 0);

    // keep-comment: the badges that are the same everywhere, and one for each area
    public static IReadOnlyList<AchievementDefinition> For(IEnumerable<AreaFact> areas)
    {
        return
        [
            .. Fixed,
            .. areas.Select(area => new AchievementDefinition($"{AreaKeyPrefix}{area.Id}", "area-complete", new WholeAreaCondition(area))),
        ];
    }

    // keep-comment: declared before Fixed, which reads it
    private static IReadOnlyList<AchievementDefinition> OpenBoxes { get; } =
    [
        .. from difficulty in Difficulties
           from length in Lengths
           select new AchievementDefinition(
               $"oneshot.{difficulty.Name}.{length.Name}",
               "oneshot",
               new OneHikeBoxCondition(new TrailBox(difficulty.Classification, length.FromKm, length.BelowKm))),
    ];

    private static IReadOnlyList<AchievementDefinition> Fixed { get; } =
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
        .. DistinctTrailLevels.Select(n => new AchievementDefinition($"trails.distinct.{n}", "trails-distinct", new DistinctTrailsCondition(n))),
        .. SameTrailLevels.Select(n => new AchievementDefinition($"trails.regular.{n}", "trails-regular", new SameTrailCondition(n))),
        .. VisitedAreaLevels.Select(n => new AchievementDefinition($"areas.visited.{n}", "areas-visited", new VisitedAreasCondition(n))),
        new AchievementDefinition("trail.seasons", "trail-seasons", new SameTrailAllSeasonsCondition(), Secret: true),
        .. WalkLevels.Select(n => new AchievementDefinition($"walks.done.{n}", "walks-done", new CompletedWalksCondition(n))),
        .. WalkLevels.Select(n => new AchievementDefinition($"walks.shared.{n}", "walks-shared", new SharedWalksCondition(n))),
        .. WalkLevels.Select(n => new AchievementDefinition($"walks.published.{n}", "walks-published", new PublishedWalksCondition(n))),
        .. WalkedByOthersLevels.Select(n => new AchievementDefinition($"walks.walkedbyothers.{n}", "walks-walkedbyothers", new WalkedByOthersCondition(n))),
        new AchievementDefinition($"walks.authors.{WalkAuthors}", "walks-authors", new WalkAuthorsCondition(WalkAuthors)),
        new AchievementDefinition($"walks.local.{LocalWalks}", "walks-local", new LocalWalksCondition(LocalWalks, LocalWalksMaxMetres)),
        new AchievementDefinition("walks.firstwalker", "walks-firstwalker", new FirstWalkerCondition(), Secret: true),
        .. OpenBoxes,
        .. Difficulties.Select(d => new AchievementDefinition(
            $"oneshot.{d.Name}.extreme", "oneshot", new OneHikeBoxCondition(new TrailBox(d.Classification, ExtremeKm, null)), Secret: true)),
        new AchievementDefinition(
            "oneshot.all", "state-complete", new AllBoxesCondition([.. OpenBoxes.Select(b => b.Condition).OfType<OneHikeBoxCondition>()])),
    ];
}
