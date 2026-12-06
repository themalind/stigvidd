// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using System.Globalization;
using System.Text.RegularExpressions;
using AwesomeAssertions;
using Infrastructure.Data.Entities;

namespace UnitTests.ServiceTests;

public partial class AchievementCatalogTests
{
    [GeneratedRegex("^[a-z0-9]+(\\.[a-z0-9]+)+$")]
    private static partial Regex KeyShape();

    [GeneratedRegex("^[a-z0-9]+(-[a-z0-9]+)*$")]
    private static partial Regex IconKeyShape();

    [Fact]
    public void EveryKey_IsUnique()
    {
        var duplicates = AchievementCatalog.All.GroupBy(d => d.Key).Where(g => g.Count() > 1).Select(g => g.Key);

        duplicates.Should().BeEmpty();
    }

    [Fact]
    public void EveryBadge_HasAConditionAndAnIconKey()
    {
        AchievementCatalog.All.Should().NotBeEmpty();
        AchievementCatalog.All.Should().AllSatisfy(definition =>
        {
            definition.Condition.Should().NotBeNull();
            definition.IconKey.Should().NotBeNullOrWhiteSpace();
        });
    }

    [Fact]
    public void EveryKey_IsDottedLowercaseAndFitsItsColumn()
    {
        AchievementCatalog.All.Should().AllSatisfy(definition =>
        {
            definition.Key.Should().MatchRegex(KeyShape());
            definition.Key.Length.Should().BeLessThanOrEqualTo(UserAchievement.MaxKeyLength);
        });
    }

    [Fact]
    public void EveryIconKey_IsDashedLowercase_AsTheAppsIconMapIsKeyed()
    {
        AchievementCatalog.All.Should().AllSatisfy(definition => definition.IconKey.Should().MatchRegex(IconKeyShape()));
    }

    [Fact]
    public void TotalDistanceLevels_ShareTheDistanceTotalIcon()
    {
        AchievementCatalog.All.Where(d => d.Key.StartsWith("distance.total.", StringComparison.Ordinal))
            .Should().AllSatisfy(definition => definition.IconKey.Should().Be("distance-total"));
    }

    [Fact]
    public void EveryLevel_NeedsTheNumberInItsKey()
    {
        var levelled = AchievementCatalog.All.Where(d => char.IsAsciiDigit(d.Key[^1])).ToList();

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
                _ => throw new InvalidOperationException($"{definition.Key} has a level but no known condition"),
            };
            target.Should().Be(level, definition.Key);
        });
    }

    [Fact]
    public void TheLongJourney_IsTheDistanceFromTheShireToMountDoom()
    {
        AchievementCatalog.All.Single(d => d.Key == "distance.journey").Condition
            .Should().BeOfType<TotalKmCondition>().Which.TargetKm.Should().Be(2863m);
    }

    [Fact]
    public void HikeCountLevels_CountOnlyHikesOfHalfAKilometreOrMore()
    {
        AchievementCatalog.All.Select(d => d.Condition).OfType<HikeCountCondition>()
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
        var condition = AchievementCatalog.All.Single(d => d.Key == key).Condition.Should().BeOfType<StartTimeCondition>().Subject;

        condition.From.Should().Be(new TimeOnly(fromHour, 0));
        condition.To.Should().Be(new TimeOnly(toHour, 0));
    }

    [Fact]
    public void TheTimeAndHolidayBadges_AreSecret_AndTheRestAreNot()
    {
        var secret = AchievementCatalog.All.Where(d => d.Secret).Select(d => d.Key);

        secret.Should().BeEquivalentTo(
        [
            "time.morning.1", "time.morning.10", "time.evening.1", "time.evening.10", "time.night",
            "holiday.midsummer", "holiday.christmas", "holiday.newyear",
        ]);
    }

    [Fact]
    public void EveryFamilyOfV1_IsInTheCatalog()
    {
        var families = AchievementCatalog.All.Select(d => d.IconKey).Distinct();

        families.Should().BeEquivalentTo(
        [
            "distance-total", "distance-journey", "distance-longest", "hikes-count", "time-morning", "time-evening", "time-night",
            "weeks", "seasons-all", "holiday-midsummer", "holiday-christmas", "holiday-newyear",
        ]);
    }
}
