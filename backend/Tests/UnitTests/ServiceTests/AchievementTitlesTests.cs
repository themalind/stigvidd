// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;

namespace UnitTests.ServiceTests;

public class AchievementTitlesTests
{
    [Fact]
    public void TheCatalogsBadges_Give23Titles()
    {
        var titles = AchievementCatalog.For([]).Select(badge => AchievementTitles.KeyFor(badge.Key)).OfType<string>().Distinct();

        titles.Should().HaveCount(23);
    }

    [Theory]
    [InlineData("oneshot.easy.extreme")]
    [InlineData("oneshot.medium.extreme")]
    [InlineData("oneshot.hard.extreme")]
    public void AnExtremelyLongTrail_GivesTheSameTitle_WhateverItsDifficulty(string badgeKey)
    {
        AchievementTitles.KeyFor(badgeKey).Should().Be("oneshot.extreme");
    }

    [Fact]
    public void TheBadgeOfAnArea_IsATitleOfItsOwn()
    {
        AchievementTitles.KeyFor("area.complete.7").Should().Be("area.complete.7");
    }

    [Theory]
    [InlineData("distance.total.5")]
    [InlineData("trails.distinct.3")]
    [InlineData("hikes.count.1")]
    public void ALevelWithoutATitle_OrABadgeWithoutOne_GivesNone(string badgeKey)
    {
        AchievementTitles.KeyFor(badgeKey).Should().BeNull();
    }

    [Fact]
    public void TheFirstTitle_IsTheLongestDistance_WhenThereAreSeveral()
    {
        var first = AchievementTitles.First([], ["distance.total.1", "distance.total.5", "distance.total.50", "time.night", "area.complete.7"]);

        first.Should().Be("distance.total.50");
    }

    [Fact]
    public void TheFirstTitle_IsTheFirstInTheCatalog_WithoutADistance()
    {
        AchievementTitles.First([], ["hikes.count.1", "time.night", "area.complete.7"]).Should().Be("time.night");
    }

    [Fact]
    public void AUserWithoutANewTitle_GetsNoFirstTitle()
    {
        AchievementTitles.First([], ["hikes.count.1"]).Should().BeNull();
    }

    [Theory]
    [InlineData("hikes.count.1", "distance.total.50")]
    [InlineData("distance.total.1", null)]
    public void ANewTitle_IsTheFirst_OnlyWhenNoEarlierBadgeGaveOne(string earlierBadge, string? expected)
    {
        AchievementTitles.First([earlierBadge], ["distance.total.50"]).Should().Be(expected);
    }
}
