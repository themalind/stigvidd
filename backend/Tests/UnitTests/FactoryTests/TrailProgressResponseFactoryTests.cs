// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Core.Spatial;
using NetTopologySuite.Geometries;

namespace UnitTests.FactoryTests;

public class TrailProgressResponseFactoryTests
{
    [Fact]
    public void Create_GivesEachCoveredStretchAsLongitudeLatitudePoints()
    {
        // Arrange: the one-point line is left out by the geometry factory
        var covered = GeoPointFactory.FromLonLatLines([
            [new Coordinate(15.0, 58.0), new Coordinate(15.1, 58.1)],
            [new Coordinate(15.2, 58.2)],
            [new Coordinate(15.3, 58.3), new Coordinate(15.4, 58.4), new Coordinate(15.5, 58.5)],
        ]);

        // Act
        var response = new TrailProgressResponseFactory().Create(42.5m, 2, covered);

        // Assert
        response.CoveragePercent.Should().Be(42.5m);
        response.TimesCompleted.Should().Be(2);
        response.CoveredParts.Should().HaveCount(2);
        response.CoveredParts[0].Should().HaveCount(2);
        response.CoveredParts[0][0].Longitude.Should().Be(15.0);
        response.CoveredParts[0][0].Latitude.Should().Be(58.0);
        response.CoveredParts[1].Should().HaveCount(3);
        covered.SRID.Should().Be(GeoPointFactory.Wgs84Srid);
    }

    [Fact]
    public void Empty_HasNothingCovered()
    {
        // Act
        var response = new TrailProgressResponseFactory().Empty();

        // Assert
        response.CoveragePercent.Should().Be(0m);
        response.TimesCompleted.Should().Be(0);
        response.CoveredParts.Should().BeEmpty();
    }
}
