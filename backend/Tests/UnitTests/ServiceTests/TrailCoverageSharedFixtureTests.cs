// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using AwesomeAssertions;
using Core.Spatial;
using NetTopologySuite.Geometries;
using System.Text.Json;

namespace UnitTests.ServiceTests;

// keep-comment: the app fills in the trail live from the same file (app/src/utils/geo/__tests__/fixtures) and must reach these numbers
public class TrailCoverageSharedFixtureTests
{
    private static readonly JsonElement Fixture = Load();
    private static readonly TrailProgressLimits Limits = new();

    private static JsonElement Load()
    {
        var path = Path.Combine(AppContext.BaseDirectory, "TestData", "trail-coverage-shared.json");
        using var document = JsonDocument.Parse(File.ReadAllText(path));
        return document.RootElement.Clone();
    }

    private static LineString Line(JsonElement positions)
    {
        return GeoPointFactory.FromLonLatPath(positions.EnumerateArray().Select(p => new Coordinate(p[0].GetDouble(), p[1].GetDouble())));
    }

    private static decimal PercentOf(string trail, params string[] walks)
    {
        var coverage = new TrailCoverage(Line(Fixture.GetProperty(trail)), Limits);
        MultiLineString? covered = null;

        foreach (var walk in walks)
        {
            var path = Line(Fixture.GetProperty("walks").GetProperty(walk));
            var walked = coverage.WalkedNear(path, [.. Enumerable.Repeat(true, path.NumPoints - 1)]);
            covered = coverage.Merge(covered, walked);
        }

        return coverage.Percent(covered);
    }

    [Theory]
    [InlineData("trail", 100.00, "wholeLap")]
    [InlineData("trail", 49.97, "halfLap")]
    [InlineData("trail", 99.95, "halfLap", "secondHalf")]
    [InlineData("trail", 0.00, "parallelOutside40")]
    [InlineData("outAndBackTrail", 99.91, "outAndBackOneWay")]
    public void TheSharedWalks_CoverWhatTheAppAlsoShows(string trail, double expected, params string[] walks)
    {
        PercentOf(trail, walks).Should().Be((decimal)expected);
    }
}
