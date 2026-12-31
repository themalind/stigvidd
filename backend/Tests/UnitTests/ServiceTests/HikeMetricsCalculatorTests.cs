// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data.Entities;

namespace UnitTests.ServiceTests;

public class HikeMetricsCalculatorTests
{
    private static readonly HikeMetricsLimits Limits = new();
    private static readonly DateTime SavedAt = new(2026, 12, 5, 23, 30, 0, DateTimeKind.Utc);

    // keep-comment: 1 km walked, a 5 km ride during the pause, then 1 km walked
    private static readonly NetTopologySuite.Geometries.LineString TwoWalksAndARide = Utilities.GeoPath(
        (12.9400, 57.7200), (12.9400, 57.7290),
        (12.9400, 57.7740), (12.9400, 57.7830));

    private static HikeTrackTimes Times(params int[] segmentStarts)
    {
        return new HikeTrackTimes
        {
            StartedAt = new DateTime(2026, 12, 5, 6, 30, 0, DateTimeKind.Utc),
            UtcOffsetMinutes = 60,
            PointOffsetsSeconds = [0, 600, 1800, 2400],
            SegmentStarts = [.. segmentStarts],
        };
    }

    [Fact]
    public void Calculate_WithTimes_CountsEachSegmentButNotTheStepBetweenThem()
    {
        // Act
        var metrics = HikeMetricsCalculator.Calculate(TwoWalksAndARide, Times(0, 2), 7m, SavedAt, Limits);

        // Assert
        metrics.CountedKm.Should().BeInRange(1.99m, 2.01m);
    }

    [Fact]
    public void Calculate_WithTimes_TakesTheStartAndTheOffsetFromThem()
    {
        // Act
        var metrics = HikeMetricsCalculator.Calculate(TwoWalksAndARide, Times(0, 2), 7m, SavedAt, Limits);

        // Assert
        metrics.StartedAt.Should().Be(new DateTime(2026, 12, 5, 6, 30, 0, DateTimeKind.Utc));
        metrics.UtcOffsetMinutes.Should().Be(60);
    }

    [Fact]
    public void Calculate_WithTimes_IgnoresTheLengthTheAppReported()
    {
        // Act
        var metrics = HikeMetricsCalculator.Calculate(TwoWalksAndARide, Times(0, 2), 0.5m, SavedAt, Limits);

        // Assert
        metrics.CountedKm.Should().BeInRange(1.99m, 2.01m);
    }

    [Fact]
    public void Calculate_WithoutTimes_TakesTheShorterOfThePathAndTheReportedLength()
    {
        // Act
        var reportedShorter = HikeMetricsCalculator.Calculate(TwoWalksAndARide, null, 2m, SavedAt, Limits);
        var pathShorter = HikeMetricsCalculator.Calculate(TwoWalksAndARide, null, 50m, SavedAt, Limits);

        // Assert
        reportedShorter.CountedKm.Should().Be(2m);
        pathShorter.CountedKm.Should().BeApproximately((decimal)PathMetrics.LengthMetres(TwoWalksAndARide) / 1000m, 0.001m);
    }

    [Fact]
    public void Calculate_WithTimes_EndsAtTheLastPoint()
    {
        // Act
        var metrics = HikeMetricsCalculator.Calculate(TwoWalksAndARide, Times(0, 2), 7m, SavedAt, Limits);

        // Assert
        metrics.EndedAt.Should().Be(new DateTime(2026, 12, 5, 7, 10, 0, DateTimeKind.Utc));
    }

    [Fact]
    public void Calculate_WithTimes_DatesTheHikeByTheWalkersClock()
    {
        // Arrange: 23:30 UTC is already the next day at UTC+1
        var times = Times(0, 2);
        times.StartedAt = new DateTime(2026, 12, 5, 23, 30, 0, DateTimeKind.Utc);

        // Act
        var metrics = HikeMetricsCalculator.Calculate(TwoWalksAndARide, times, 7m, SavedAt.AddHours(1), Limits);

        // Assert
        metrics.LocalDate.Should().Be(new DateOnly(2026, 12, 6));
    }

    [Fact]
    public void Calculate_WithThePhonesClockAhead_CorrectsTheDay_AndKeepsTheRecordedStart()
    {
        // Arrange: 40 minutes saved as they ended, 00:30 at UTC+1, so the walk began the evening before
        var times = Times(0, 2);
        times.StartedAt = SavedAt.AddDays(2).AddMinutes(-40);

        // Act
        var metrics = HikeMetricsCalculator.Calculate(TwoWalksAndARide, times, 7m, SavedAt, Limits);

        // Assert
        metrics.LocalDate.Should().Be(new DateOnly(2026, 12, 5));
        metrics.StartedAt.Should().Be(SavedAt.AddDays(2).AddMinutes(-40));
    }

    [Fact]
    public void Calculate_WithoutTimes_DatesTheHikeByTheDayItWasSaved()
    {
        // Act
        var metrics = HikeMetricsCalculator.Calculate(TwoWalksAndARide, null, 7m, SavedAt, Limits);

        // Assert
        metrics.LocalDate.Should().Be(new DateOnly(2026, 12, 5));
        metrics.EndedAt.Should().BeNull();
    }

    [Fact]
    public void Calculate_FingerprintsThePath()
    {
        // Act
        var metrics = HikeMetricsCalculator.Calculate(TwoWalksAndARide, null, 7m, SavedAt, Limits);

        // Assert
        metrics.PathFingerprint.Should().Be(Core.TrailImport.Matching.GeometryFingerprint.Compute(TwoWalksAndARide));
    }

    [Fact]
    public void Calculate_WithoutTimes_HasNoStart()
    {
        // Act
        var metrics = HikeMetricsCalculator.Calculate(TwoWalksAndARide, null, 7m, SavedAt, Limits);

        // Assert
        metrics.StartedAt.Should().BeNull();
        metrics.UtcOffsetMinutes.Should().BeNull();
    }
}
