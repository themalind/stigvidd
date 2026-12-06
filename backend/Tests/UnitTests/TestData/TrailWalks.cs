// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using System.Text.Json;
using Core.Spatial;
using Infrastructure.Data.Entities;
using NetTopologySuite.Geometries;
using NetTopologySuite.LinearReferencing;

namespace UnitTests.TestData;

// keep-comment: a real trail and hikes recorded along it the way a phone does: a point every few metres, GPS scatter, walking pace
public static class TrailWalks
{
    private const double StepMetres = 5;
    private const int SecondsPerStep = 4;

    public static LineString ToarpDalsjonRunt()
    {
        var path = Path.Combine(AppContext.BaseDirectory, "TestData", "toarp-dalsjon-runt.geojson");
        using var document = JsonDocument.Parse(File.ReadAllText(path));
        var coordinates = document.RootElement.GetProperty("geometry").GetProperty("coordinates")
            .EnumerateArray()
            .Select(pair => new Coordinate(pair[0].GetDouble(), pair[1].GetDouble()));

        return GeoPointFactory.FromLonLatPath(coordinates);
    }

    // keep-comment: from fraction to fraction of the trail's length; offsetMetres moves the whole walk sideways, scatter is per point
    public static LineString Walk(LineString trail, double fromFraction, double toFraction, double offsetMetres = 0, double scatterMetres = 8, int seed = 1)
    {
        var projection = LocalMetricProjection.CentredOn(trail.EnvelopeInternal);
        var projected = projection.Project(trail);
        var indexed = new LengthIndexedLine(projected);
        var random = new Random(seed);
        var start = projected.Length * fromFraction;
        var end = projected.Length * toFraction;
        var points = new List<Coordinate>();

        for (var at = start; at <= end; at += StepMetres)
        {
            var here = indexed.ExtractPoint(at);
            var ahead = indexed.ExtractPoint(Math.Min(at + 1, projected.Length));
            var (nx, ny) = LeftNormal(here, ahead);
            var sideways = offsetMetres + ((random.NextDouble() * 2) - 1) * scatterMetres;
            var along = ((random.NextDouble() * 2) - 1) * scatterMetres / 2;
            var (dx, dy) = (-ny, nx);
            points.Add(projection.Unproject(new Coordinate(here.X + nx * sideways + dx * along, here.Y + ny * sideways + dy * along)));
        }

        return GeoPointFactory.FromLonLatPath(points);
    }

    // keep-comment: one segment at walking pace, starting at 06:00 UTC
    public static HikeTrackTimes WalkingTimes(LineString walk)
    {
        return new HikeTrackTimes
        {
            StartedAt = new DateTime(2026, 6, 20, 6, 0, 0, DateTimeKind.Utc),
            UtcOffsetMinutes = 120,
            PointOffsetsSeconds = [.. Enumerable.Range(0, walk.NumPoints).Select(i => i * SecondsPerStep)],
            SegmentStarts = [0],
        };
    }

    // keep-comment: two walks recorded as one hike, joined end to start
    public static LineString Join(params LineString[] walks)
    {
        return GeoPointFactory.FromLonLatPath(walks.SelectMany(walk => walk.Coordinates));
    }

    private static (double X, double Y) LeftNormal(Coordinate from, Coordinate to)
    {
        var dx = to.X - from.X;
        var dy = to.Y - from.Y;
        var length = Math.Sqrt(dx * dx + dy * dy);

        return length == 0 ? (0, 0) : (-dy / length, dx / length);
    }
}
