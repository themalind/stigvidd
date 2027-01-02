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
    public void AnUnbrokenWalkOfAWindingTrail_IsOneLine()
    {
        // Arrange
        var projection = LocalMetricProjection.CentredOn(Trail.EnvelopeInternal);
        var winding = GeoPointFactory.FromLonLatPath(
            Enumerable.Range(0, 200).Select(i => projection.Unproject(new Coordinate(i * 5, 150 * Math.Sin(i / 40.0) + 3 * Math.Sin(i * 1.7)))));

        // Act
        var walked = new TrailCoverage(winding, Limits).WalkedNear(winding, AllCounted(winding));

        // Assert
        walked.NumGeometries.Should().Be(1);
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
        var redrawn = new TrailCoverage(redrawnToThatHalf, Limits);
        var percent = redrawn.Percent(redrawn.OntoThisLine(walkedFirstHalf));

        // Assert
        percent.Should().BeGreaterThanOrEqualTo(95m);
    }

    [Fact]
    public void AStretchStoredOnAnOlderLine_CountsWhereItLiesWithinTheGpsTolerance()
    {
        // Arrange
        var covered = Walked(TrailWalks.Walk(Trail, 0, 1));
        var movedTenMetres = new TrailCoverage(GeoPointFactory.FromLonLatPath(Trail.Coordinates.Select(c => new Coordinate(c.X, c.Y + Metres(10)))), Limits);

        // Act
        var percent = movedTenMetres.Percent(movedTenMetres.OntoThisLine(covered));

        // Assert
        percent.Should().BeGreaterThanOrEqualTo(98m);
    }

    [Fact]
    public void AStoredStretch_DoesNotSpreadToTheParallelLegOfAHairpin()
    {
        // Arrange: three legs 20 m apart, walked 15 m outside the first, so only that one is within the tolerance
        const double west = 12.9;
        const double east = 12.91;
        const double south = 57.7;
        var hairpins = new TrailCoverage(GeoPointFactory.FromLonLatPath(
        [
            new Coordinate(west, south), new Coordinate(east, south),
            new Coordinate(east, south + Metres(20)), new Coordinate(west, south + Metres(20)),
            new Coordinate(west, south + Metres(40)), new Coordinate(east, south + Metres(40)),
        ]), Limits);
        var outsideTheFirstLeg = GeoPointFactory.FromLonLatPath([new Coordinate(west, south - Metres(15)), new Coordinate(east, south - Metres(15))]);

        // Act
        var covered = hairpins.WalkedNear(outsideTheFirstLeg, [true]);
        for (var i = 0; i < 3; i++)
        {
            covered = hairpins.Merge(covered, covered);
        }

        // Assert
        hairpins.Percent(covered).Should().BeInRange(30m, 35m);
    }

    private static double Metres(double northwards)
    {
        return northwards / 111_370;
    }

    [Fact]
    public void TheWalkedStretches_AreTheTrailItself_AsLongAsTheShareCovered()
    {
        // Act
        var onTrail = Walked(TrailWalks.Walk(Trail, 0, 0.5));

        // Assert
        var share = onTrail.Geometries.OfType<LineString>().Sum(PathMetrics.LengthMetres) / PathMetrics.LengthMetres(Trail);
        ((decimal)share * 100m).Should().BeApproximately(Coverage.Percent(onTrail), 1m);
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
    public void APauseInAStretch_DoesNotEndIt()
    {
        // Arrange
        var walk = TrailWalks.Walk(Trail, 0.1, 0.18);
        var counted = AllCounted(walk);
        // keep-comment: four steps, 20 m
        Array.Fill(counted, false, counted.Length / 2, 4);

        // Act
        var stretch = LongestStretch(Coverage, walk, counted);

        // Assert
        stretch.Should().BeGreaterThan(PathMetrics.LengthMetres(Trail) * 0.075);
    }

    [Fact]
    public void TwoStretchesFarApart_AreNotAddedTogether()
    {
        // Arrange
        var first = TrailWalks.Walk(Trail, 0.1, 0.14);
        var walk = TrailWalks.Join(first, TrailWalks.Walk(Trail, 0.5, 0.54, seed: 2));
        var counted = AllCounted(walk);
        counted[first.NumPoints - 1] = false;

        // Act
        var stretch = LongestStretch(Coverage, walk, counted);

        // Assert
        stretch.Should().BeLessThan(PathMetrics.LengthMetres(Trail) * 0.06);
    }

    [Fact]
    public void AStretchPastPlacesWhereTheTrailCrossesItself_IsMeasuredWhole()
    {
        // Arrange
        var coverage = new TrailCoverage(InMetres((0, 0), (450, 0), (450, 200), (300, 200), (300, -200), (150, -200), (150, 200)), Limits);
        var walk = InMetres((0, 0), (450, 0));

        // Act
        var stretch = LongestStretch(coverage, walk, AllCounted(walk));

        // Assert
        stretch.Should().BeApproximately(450, 5);
    }

    [Fact]
    public void AStretchOfATrailWithTwoLegsSideBySide_IsNoLongerThanTheHikeAlongIt()
    {
        // Arrange
        var coverage = new TrailCoverage(InMetres((0, 0), (500, 0), (500, 10), (0, 10)), Limits);
        var walk = TrailWalks.Walk(InMetres((200, -200), (200, 0), (310, 0), (310, -200)), 0, 1, scatterMetres: 0);

        // Act
        var stretch = LongestStretch(coverage, walk, AllCounted(walk));

        // Assert
        stretch.Should().BeInRange(110, 170);
    }

    private static LineString InMetres(params (double X, double Y)[] metres)
    {
        var projection = LocalMetricProjection.CentredOn(Trail.EnvelopeInternal);
        return GeoPointFactory.FromLonLatPath(metres.Select(m => projection.Unproject(new Coordinate(m.X, m.Y))));
    }

    private static double LongestStretch(TrailCoverage coverage, LineString walk, bool[] counted)
    {
        return coverage.LongestStretchMetres(coverage.WalkedNear(walk, counted), walk, counted);
    }

    [Fact]
    public void NothingCovered_IsZero()
    {
        Coverage.LongestStretchMetres(Coverage.OntoThisLine(null), Trail, AllCounted(Trail)).Should().Be(0);
        Coverage.Percent(null).Should().Be(0m);
        Coverage.OntoThisLine(null).IsEmpty.Should().BeTrue();
    }
}
