// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using NetTopologySuite.Geometries;
using WebDataContracts.ResponseModels.Achievement;

namespace Core.Factories.Achievements;

public class TrailProgressResponseFactory
{
    public TrailProgressResponse Empty()
    {
        return new TrailProgressResponse { CoveragePercent = 0m, TimesCompleted = 0, CoveredParts = [] };
    }

    public TrailProgressResponse Create(decimal coveragePercent, int timesCompleted, MultiLineString coveredParts)
    {
        return new TrailProgressResponse
        {
            CoveragePercent = coveragePercent,
            TimesCompleted = timesCompleted,
            CoveredParts = [.. coveredParts.Geometries
                .OfType<LineString>()
                .Select(line => line.Coordinates.Select(c => new WebDataContracts.Coordinate(c.X, c.Y)).ToList())],
        };
    }
}
