// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using NetTopologySuite.Geometries;

namespace Core.Spatial;

public static class CoordinatePathParser
{
    // keep-comment: the app caps a recording at 12 h with a fix a second, 43,200 points
    public const int MaxCoordinates = 50_000;
    // keep-comment: about 105 characters a point with its time and segment
    public const int MaxJsonLength = 6_000_000;

    public static LineString? TryParse(string json)
    {
        return TryParsePoints(json) is { } points ? ToPath(points) : null;
    }

    public static LineString ToPath(IEnumerable<WebDataContracts.RecordedCoordinate> points)
    {
        return GeoPointFactory.FromLonLatPath(points.Select(c => new Coordinate(c.Longitude, c.Latitude)));
    }

    public static WebDataContracts.RecordedCoordinate[]? TryParsePoints(string json)
    {
        WebDataContracts.RecordedCoordinate[]? parsed;

        try
        {
            parsed = Newtonsoft.Json.JsonConvert.DeserializeObject<WebDataContracts.RecordedCoordinate[]>(json);
        }
        catch (Newtonsoft.Json.JsonException)
        {
            return null;
        }

        if (parsed is null || parsed.Length < 2 || parsed.Length > MaxCoordinates)
            return null;

        if (parsed.Any(c =>
                !double.IsFinite(c.Latitude) || !double.IsFinite(c.Longitude) ||
                c.Latitude < -90 || c.Latitude > 90 ||
                c.Longitude < -180 || c.Longitude > 180))
            return null;

        return parsed;
    }
}
