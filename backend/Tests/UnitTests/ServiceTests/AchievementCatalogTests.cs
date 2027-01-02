// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using System.Globalization;
using System.Text.RegularExpressions;
using AwesomeAssertions;
using Infrastructure.Data.Entities;
using Infrastructure.Enums;
using UnitTests.TestData;

namespace UnitTests.ServiceTests;

public partial class AchievementCatalogTests
{
    [GeneratedRegex("^[a-z0-9]+(\\.[a-z0-9]+)+$")]
    private static partial Regex KeyShape();

    [GeneratedRegex("^[a-z0-9]+(-[a-z0-9]+)*$")]
    private static partial Regex IconKeyShape();

    private static readonly IReadOnlyList<AchievementDefinition> All = AchievementCatalog.For([TrailFacts.Area(17, 1), TrailFacts.Area(18, 2)]);

    [Fact]
    public void EveryArea_HasABadgeOfItsOwn_KeyedOnItsId()
    {
        All.Where(d => d.IconKey == "area-complete").Select(d => d.Key).Should().Equal("area.complete.17", "area.complete.18");
    }

    [Fact]
    public void EveryKey_IsUnique()
    {
        var duplicates = All.GroupBy(d => d.Key).Where(g => g.Count() > 1).Select(g => g.Key);

        duplicates.Should().BeEmpty();
    }

    [Fact]
    public void EveryKey_IsDottedLowercaseAndFitsItsColumn()
    {
        All.Should().AllSatisfy(definition =>
        {
            definition.Key.Should().MatchRegex(KeyShape());
            definition.Key.Length.Should().BeLessThanOrEqualTo(UserAchievement.MaxKeyLength);
        });
    }

    [Fact]
    public void EveryIconKey_IsDashedLowercase_AsTheAppsIconMapIsKeyed()
    {
        All.Should().AllSatisfy(definition => definition.IconKey.Should().MatchRegex(IconKeyShape()));
    }

    [Fact]
    public void TotalDistanceLevels_ShareTheDistanceTotalIcon()
    {
        All.Where(d => d.Key.StartsWith("distance.total.", StringComparison.Ordinal))
            .Should().AllSatisfy(definition => definition.IconKey.Should().Be("distance-total"));
    }

    [Fact]
    public void EveryLevel_NeedsTheNumberInItsKey()
    {
        var levelled = All.Where(d => char.IsAsciiDigit(d.Key[^1]) && d.Condition is not WholeAreaCondition).ToList();

        levelled.Should().NotBeEmpty();
        levelled.Should().AllSatisfy(definition =>
        {
            var level = decimal.Parse(definition.Key[(definition.Key.LastIndexOf('.') + 1)..], CultureInfo.InvariantCulture);
            decimal target = definition.Condition switch
            {
                TotalKmCondition total => total.TargetKm,
                LongestHikeCondition longest => longest.TargetKm,
                HikeCountCondition count => count.TargetCount,
                StartTimeCondition start => start.TargetCount,
                DistinctWeeksCondition weeks => weeks.TargetWeeks,
                DistinctTrailsCondition trails => trails.TargetCount,
                SameTrailCondition laps => laps.TargetCount,
                VisitedAreasCondition areas => areas.TargetCount,
                CompletedWalksCondition walks => walks.TargetCount,
                SharedWalksCondition shared => shared.TargetCount,
                PublishedWalksCondition published => published.TargetCount,
                WalkedByOthersCondition walked => walked.TargetCount,
                WalkAuthorsCondition authors => authors.TargetCount,
                LocalWalksCondition local => local.TargetCount,
                _ => throw new InvalidOperationException($"{definition.Key} has a level but no known condition"),
            };
            target.Should().Be(level, definition.Key);
        });
    }

    [Fact]
    public void TheLongJourney_IsTheDistanceFromTheShireToMountDoom()
    {
        All.Single(d => d.Key == "distance.journey").Condition
            .Should().BeOfType<TotalKmCondition>().Which.TargetKm.Should().Be(2863m);
    }

    [Fact]
    public void HikeCountLevels_CountOnlyHikesOfHalfAKilometreOrMore()
    {
        All.Select(d => d.Condition).OfType<HikeCountCondition>()
            .Should().NotBeEmpty().And.AllSatisfy(condition => condition.MinKm.Should().Be(0.5m));
    }

    [Theory]
    [InlineData("time.morning.1", 4, 7)]
    [InlineData("time.morning.10", 4, 7)]
    [InlineData("time.evening.1", 20, 0)]
    [InlineData("time.evening.10", 20, 0)]
    [InlineData("time.night", 0, 4)]
    public void StartTimeBadges_HaveTheirWindow(string key, int fromHour, int toHour)
    {
        var condition = All.Single(d => d.Key == key).Condition.Should().BeOfType<StartTimeCondition>().Subject;

        condition.From.Should().Be(new TimeOnly(fromHour, 0));
        condition.To.Should().Be(new TimeOnly(toHour, 0));
    }

    [Fact]
    public void TheTimeHolidayHomeGroundHiddenPathAndExtremeBadges_AreSecret_AndTheRestAreNot()
    {
        var secret = All.Where(d => d.Secret).Select(d => d.Key);

        secret.Should().BeEquivalentTo(
        [
            "time.morning.1", "time.morning.10", "time.evening.1", "time.evening.10", "time.night",
            "holiday.midsummer", "holiday.christmas", "holiday.newyear", "trail.seasons", "walks.firstwalker",
            "oneshot.easy.extreme", "oneshot.medium.extreme", "oneshot.hard.extreme",
        ]);
    }

    [Theory]
    [InlineData("short", 0, 5)]
    [InlineData("mid", 5, 10)]
    [InlineData("long", 10, 15)]
    [InlineData("xlong", 15, 20)]
    [InlineData("xxlong", 20, 30)]
    [InlineData("extreme", 30, null)]
    public void EachLength_HasABoxForEachDifficulty(string length, int fromKm, int? belowKm)
    {
        var boxes = All.Where(d => d.Key.EndsWith($".{length}", StringComparison.Ordinal))
            .ToDictionary(d => d.Key, d => d.Condition.Should().BeOfType<OneHikeBoxCondition>().Which.Box);

        boxes.Should().BeEquivalentTo(new Dictionary<string, TrailBox>
        {
            [$"oneshot.easy.{length}"] = new(Classification.Easy, fromKm, belowKm),
            [$"oneshot.medium.{length}"] = new(Classification.Medium, fromKm, belowKm),
            [$"oneshot.hard.{length}"] = new(Classification.Hard, fromKm, belowKm),
        });
    }

    [Fact]
    public void TheWholeGrid_TakesEveryBoxButTheSecretOnes()
    {
        var open = All.Where(d => !d.Secret).Select(d => d.Condition).OfType<OneHikeBoxCondition>();

        All.Single(d => d.Key == "oneshot.all").Condition
            .Should().BeOfType<AllBoxesCondition>().Which.Boxes.Should().Equal(open);
    }

    [Fact]
    public void EveryFamily_IsInTheCatalog()
    {
        var families = All.Select(d => d.IconKey).Distinct();

        families.Should().BeEquivalentTo(
        [
            "distance-total", "distance-journey", "distance-longest", "hikes-count", "time-morning", "time-evening", "time-night",
            "weeks", "seasons-all", "holiday-midsummer", "holiday-christmas", "holiday-newyear",
            "trails-distinct", "trails-regular", "areas-visited", "trail-seasons", "area-complete", "oneshot", "state-complete",
            "walks-done", "walks-shared", "walks-published", "walks-walkedbyothers", "walks-authors", "walks-local", "walks-firstwalker",
        ]);
    }
}
