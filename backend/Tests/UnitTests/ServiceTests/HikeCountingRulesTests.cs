// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data.Entities;

namespace UnitTests.ServiceTests;

public class HikeCountingRulesTests
{
    private static readonly HikeMetricsLimits Limits = new();
    private static readonly DateOnly Day = new(2026, 12, 5);

    private static DateTime At(int hour, int minute = 0)
    {
        return new DateTime(2026, 12, 5, hour, minute, 0, DateTimeKind.Utc);
    }

    private static HikeMetrics NewHike(decimal km, DateTime? start = null, DateTime? end = null)
    {
        return new HikeMetrics { LocalDate = Day, StartedAt = start, EndedAt = end, CountedKm = km, PathFingerprint = "new" };
    }

    private static HikeCountingContext Earlier(params CountedHike[] others)
    {
        return new HikeCountingContext(false, others);
    }

    [Fact]
    public void CountedKm_WithNothingEarlier_CountsItAll()
    {
        // Act
        var counted = HikeCountingRules.CountedKm(NewHike(8m, At(9), At(11)), Earlier(), Limits);

        // Assert
        counted.Should().Be(8m);
    }

    [Fact]
    public void CountedKm_ForAPathAlreadySaved_IsZero()
    {
        // Act
        var counted = HikeCountingRules.CountedKm(NewHike(8m), new HikeCountingContext(true, []), Limits);

        // Assert
        counted.Should().Be(0m);
    }

    [Fact]
    public void CountedKm_ForTheSameWalkRecordedTwice_IsZero()
    {
        // Arrange: the same walk from the app and from a watch, a minute apart at each end
        var app = new CountedHike(Day, At(9), At(11), 8m);

        // Act
        var counted = HikeCountingRules.CountedKm(NewHike(8.2m, At(9, 1), At(11, 1)), Earlier(app), Limits);

        // Assert
        counted.Should().Be(0m);
    }

    [Fact]
    public void CountedKm_ForTheSameWalkDatedOnAnotherDay_IsZero()
    {
        // Arrange
        var other = new CountedHike(Day.AddDays(1), At(9), At(11), 8m);

        // Act
        var counted = HikeCountingRules.CountedKm(NewHike(8m, At(9), At(11)), Earlier(other), Limits);

        // Assert
        counted.Should().Be(0m);
    }

    [Fact]
    public void CountedKm_ForAWalkInsideARecordingLeftRunningSinceTheDayBefore_CountsIt()
    {
        // Arrange
        var leftRunning = new CountedHike(Day.AddDays(-1), At(18).AddDays(-1), At(9).AddDays(1), 7m);

        // Act
        var counted = HikeCountingRules.CountedKm(NewHike(6m, At(10), At(12)), Earlier(leftRunning), Limits);

        // Assert
        counted.Should().Be(6m);
    }

    [Fact]
    public void CountedKm_LeavesAnotherDaysKmOutOfTheDailyCap()
    {
        // Arrange
        var dayBefore = new CountedHike(Day.AddDays(-1), At(6).AddDays(-1), At(20).AddDays(-1), 100m);

        // Act
        var counted = HikeCountingRules.CountedKm(NewHike(5m, At(12), At(15)), Earlier(dayBefore), Limits);

        // Assert
        counted.Should().Be(5m);
    }

    [Fact]
    public void CountedKm_ForTwoWalksTheSameDayWithASimilarStart_CountsBoth()
    {
        // Arrange: the same start and route, morning and evening
        var morning = new CountedHike(Day, At(7), At(8), 5m);

        // Act
        var counted = HikeCountingRules.CountedKm(NewHike(5m, At(18), At(19)), Earlier(morning), Limits);

        // Assert
        counted.Should().Be(5m);
    }

    [Fact]
    public void CountedKm_WithASmallOverlap_CountsIt()
    {
        // Arrange: the first recording was stopped ten minutes late
        var first = new CountedHike(Day, At(9), At(10, 10), 5m);

        // Act
        var counted = HikeCountingRules.CountedKm(NewHike(5m, At(10), At(11)), Earlier(first), Limits);

        // Assert
        counted.Should().Be(5m);
    }

    [Theory]
    [InlineData(10, 0)]
    [InlineData(12, 3)]
    public void CountedKm_ForAHikeWithNoLengthInTime_IsTheSameWalkOnlyInsideAnother(int hour, decimal expected)
    {
        // Arrange: a single timed point, inside or outside an earlier walk
        var earlier = new CountedHike(Day, At(9), At(11), 5m);

        // Act
        var counted = HikeCountingRules.CountedKm(NewHike(3m, At(hour), At(hour)), Earlier(earlier), Limits);

        // Assert
        counted.Should().Be(expected);
    }

    [Fact]
    public void CountedKm_WithoutTimes_IsNeverTakenForTheSameWalkByTime()
    {
        // Arrange
        var earlier = new CountedHike(Day, null, null, 5m);

        // Act
        var counted = HikeCountingRules.CountedKm(NewHike(5m), Earlier(earlier), Limits);

        // Assert
        counted.Should().Be(5m);
    }

    [Theory]
    [InlineData(50, 20, 20)]
    [InlineData(90, 15, 10)]
    [InlineData(100, 5, 0)]
    public void CountedKm_CountsOnlyUpToTheDailyCap(decimal earlierKm, decimal newKm, decimal expected)
    {
        // Arrange
        var earlier = new CountedHike(Day, At(6), At(8), earlierKm);

        // Act
        var counted = HikeCountingRules.CountedKm(NewHike(newKm, At(12), At(15)), Earlier(earlier), Limits);

        // Assert
        counted.Should().Be(expected);
    }
}
