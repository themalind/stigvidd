// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Infrastructure.Data.Entities;
using NetTopologySuite.Geometries;

namespace UnitTests.ServiceTests;

public class HikeMetricsBackfillTests
{
    private static readonly HikeMetricsLimits Limits = new();

    // keep-comment: about 1 km due north
    private static LineString Path(double startLatitude)
    {
        return Utilities.GeoPath((12.94, startLatitude), (12.94, startLatitude + 0.009));
    }

    private static UncountedHike Hike(int id, LineString path, decimal reportedKm, int day)
    {
        return new UncountedHike(id, path, null, reportedKm, new DateTime(2026, 3, day, 12, 0, 0, DateTimeKind.Utc));
    }

    [Fact]
    public void Calculate_GivesEachHikeItsRow_DatedByWhenItWasSaved()
    {
        // Act
        var created = HikeMetricsBackfill.Calculate([Hike(7, Path(57.70), 5m, 2)], [], Limits);

        // Assert
        var metrics = created.Should().ContainSingle().Subject;
        metrics.HikeId.Should().Be(7);
        metrics.LocalDate.Should().Be(new DateOnly(2026, 3, 2));
        metrics.StartedAt.Should().BeNull();
        metrics.CountedKm.Should().BeInRange(0.99m, 1.01m);
    }

    [Fact]
    public void Calculate_CountsTheSamePathOnlyForTheOldestHike()
    {
        // Arrange: listed newest first, to show the order is by when they were saved
        var path = Path(57.70);

        // Act
        var created = HikeMetricsBackfill.Calculate([Hike(2, path, 5m, 9), Hike(1, path, 5m, 2)], [], Limits);

        // Assert
        created.Single(m => m.HikeId == 1).CountedKm.Should().BeGreaterThan(0m);
        created.Single(m => m.HikeId == 2).CountedKm.Should().Be(0m);
    }

    [Fact]
    public void Calculate_LeavesOutAPathThatAlreadyHasMetrics()
    {
        // Arrange
        var path = Path(57.70);
        var saved = new SavedHikeMetrics(new DateOnly(2026, 2, 1), Core.TrailImport.Matching.GeometryFingerprint.Compute(path), null, null, 1m);

        // Act
        var created = HikeMetricsBackfill.Calculate([Hike(1, path, 5m, 2)], [saved], Limits);

        // Assert
        created.Single().CountedKm.Should().Be(0m);
    }

    [Fact]
    public void Calculate_LeavesOutTheSameWalkDatedOnAnotherDay()
    {
        // Arrange: an hour from 23:55 on 1 March, and its copy started five minutes past midnight
        var start = new DateTime(2026, 3, 1, 23, 55, 0, DateTimeKind.Utc);
        var saved = new SavedHikeMetrics(new DateOnly(2026, 3, 1), "other path", start, start.AddHours(1), 1m);
        var times = new HikeTrackTimes { StartedAt = start.AddMinutes(10), UtcOffsetMinutes = 0, PointOffsetsSeconds = [0, 3000], SegmentStarts = [0] };

        // Act
        var created = HikeMetricsBackfill.Calculate([Hike(1, Path(57.70), 1m, 2) with { TrackTimes = times }], [saved], Limits);

        // Assert
        var metrics = created.Should().ContainSingle().Subject;
        metrics.LocalDate.Should().Be(new DateOnly(2026, 3, 2));
        metrics.CountedKm.Should().Be(0m);
    }

    [Fact]
    public void Calculate_AppliesTheDailyCapAcrossOldHikes()
    {
        // Arrange: a low cap, and two 1 km hikes saved the same day
        var limits = new HikeMetricsLimits { DailyCapKm = 1.5m };

        // Act
        var created = HikeMetricsBackfill.Calculate([Hike(1, Path(57.70), 5m, 2), Hike(2, Path(57.80), 5m, 2)], [], limits);

        // Assert
        created.Sum(m => m.CountedKm).Should().Be(1.5m);
    }
}
