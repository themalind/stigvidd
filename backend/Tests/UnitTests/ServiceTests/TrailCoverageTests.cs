// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Core.Spatial;
using NetTopologySuite.Geometries;
using UnitTests.TestData;

namespace UnitTests.ServiceTests;

public class TrailCoverageTests
{
    private static readonly TrailProgressLimits Limits = new();
    private static readonly LineString Trail = TrailWalks.ToarpDalsjonRunt();
    private static readonly TrailCoverage Coverage = new(Trail, Limits);

    private static MultiLineString Walked(LineString walk)
    {
        return Coverage.WalkedNear(walk, AllCounted(walk));
    }

    private static bool[] AllCounted(LineString walk)
    {
        return [.. Enumerable.Repeat(true, walk.NumPoints - 1)];
    }

    [Fact]
    public void AWholeLapWithGpsScatter_CoversTheWholeTrail()
    {
        Coverage.Percent(Walked(TrailWalks.Walk(Trail, 0, 1))).Should().BeGreaterThanOrEqualTo(98m);
    }

    [Fact]
    public void HalfALap_CoversHalfTheTrail()
    {
        Coverage.Percent(Walked(TrailWalks.Walk(Trail, 0, 0.5))).Should().BeInRange(47m, 53m);
    }

    [Theory]
    [InlineData(-30)]
    [InlineData(-45)]
    [InlineData(-60)]
    public void AParallelPathOutsideTheLoop_CoversAlmostNothing(double offsetMetres)
    {
        Coverage.Percent(Walked(TrailWalks.Walk(Trail, 0, 1, offsetMetres, scatterMetres: 3))).Should().BeLessThan(5m);
    }

    [Theory]
    [InlineData(30)]
    [InlineData(45)]
    [InlineData(60)]
    public void AParallelPathInsideTheLoop_CoversOnlyWhereTheBendsBringItWithinTheTolerance(double offsetMetres)
    {
        Coverage.Percent(Walked(TrailWalks.Walk(Trail, 0, 1, offsetMetres, scatterMetres: 3))).Should().BeLessThan(15m);
    }

    [Fact]
    public void AShortCutOfUnderATenth_StillCompletesTheLap()
    {
        // Arrange
        var lap = TrailWalks.Join(TrailWalks.Walk(Trail, 0, 0.45), TrailWalks.Walk(Trail, 0.53, 1, seed: 2));

        // Act
        var percent = Coverage.Percent(Walked(lap));

        // Assert
        percent.Should().BeLessThan(100m);
        percent.Should().BeGreaterThanOrEqualTo(Limits.CompletePercent);
    }

    [Fact]
    public void TwoHalvesMerged_CoverTheWholeTrail()
    {
        // Arrange
        var first = Walked(TrailWalks.Walk(Trail, 0, 0.5));
        var second = Walked(TrailWalks.Walk(Trail, 0.5, 1, seed: 2));

        // Act
        var merged = Coverage.Merge(first, second);

        // Assert
        Coverage.Percent(merged).Should().BeGreaterThanOrEqualTo(98m);
    }

    [Fact]
    public void StepsTheCheatCheckStruck_CoverNothing()
    {
        // Arrange
        var lap = TrailWalks.Walk(Trail, 0, 1);
        var firstHalfOnly = AllCounted(lap).Select((_, i) => i < lap.NumPoints / 2).ToArray();

        // Act
        var percent = Coverage.Percent(Coverage.WalkedNear(lap, firstHalfOnly));

        // Assert
        percent.Should().BeInRange(47m, 53m);
    }

    [Fact]
    public void AWalkThatStops_DoesNotCoverTheStretchPastItsEnd()
    {
        // Arrange
        var tenth = TrailWalks.Walk(Trail, 0, 0.1, scatterMetres: 0);

        // Act
        var percent = Coverage.Percent(Walked(tenth));

        // Assert
        percent.Should().BeInRange(9.5m, 10.5m);
    }

    [Fact]
    public void ARedrawnTrail_IsMeasuredAgainstItsNewLine()
    {
        // Arrange
        var walkedFirstHalf = Walked(TrailWalks.Walk(Trail, 0, 0.5));
        var redrawnToThatHalf = GeoPointFactory.FromLonLatPath(Trail.Coordinates.Take(Trail.NumPoints / 2));

        // Act
        var percent = new TrailCoverage(redrawnToThatHalf, Limits).Percent(walkedFirstHalf);

        // Assert
        percent.Should().BeGreaterThanOrEqualTo(95m);
    }

    [Fact]
    public void TheCoveredTrail_IsTheTrailItself_AsLongAsTheShareCovered()
    {
        // Arrange
        var walked = Walked(TrailWalks.Walk(Trail, 0, 0.5));

        // Act
        var onTrail = Coverage.CoveredTrail(walked);

        // Assert
        var share = onTrail.Geometries.OfType<LineString>().Sum(PathMetrics.LengthMetres) / PathMetrics.LengthMetres(Trail);
        ((decimal)share * 100m).Should().BeApproximately(Coverage.Percent(walked), 1m);
        onTrail.SRID.Should().Be(GeoPointFactory.Wgs84Srid);
    }

    [Fact]
    public void MergingTheSameStretchesAgain_DoesNotGrowThem()
    {
        // Arrange
        var covered = Walked(TrailWalks.Walk(Trail, 0.1, 0.4));
        var before = Coverage.Percent(covered);

        // Act
        var again = covered;
        for (var i = 0; i < 20; i++)
        {
            again = Coverage.Merge(again, covered);
        }

        // Assert
        Coverage.Percent(again).Should().Be(before);
    }

    [Fact]
    public void NothingCovered_IsZero()
    {
        Coverage.Percent(null).Should().Be(0m);
        Coverage.CoveredTrail(null).IsEmpty.Should().BeTrue();
    }
}
