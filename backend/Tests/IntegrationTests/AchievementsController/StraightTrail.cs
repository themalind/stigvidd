// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data;

namespace IntegrationTests.AchievementsController;

// keep-comment: a seeded trail redrawn as a straight line 2 km north, and walks along it
public static class StraightTrail
{
    public const string TrailIdentifier = "11a1b2c3-d4e5-4f6a-7b8c-9d0e1f2a3b4c";
    public const int TrailId = 1;

    private const double Longitude = 15.0;
    private const double SouthLatitude = 58.0;

    // keep-comment: a degree of latitude is about 111 km
    private const double NorthLatitude = 58.018;

    // keep-comment: the gap between the points of a walk, in degrees of latitude
    private const double TwentyMetres = 0.00018;

    public static void Draw(StigViddDbContext db)
    {
        var trail = db.Trails.Single(t => t.Id == TrailId);
        trail.GeoPath = Utilities.GeoPath([.. Enumerable.Range(0, 21).Select(i => (Longitude, SouthLatitude + (NorthLatitude - SouthLatitude) * i / 20))]);
        trail.TrailLength = 2.0m;
        trail.Classification = 1;
        db.SaveChanges();
    }

    public static List<(double, double)> Stretch(double fromFraction, double toFraction)
    {
        var from = SouthLatitude + (NorthLatitude - SouthLatitude) * fromFraction;
        var to = SouthLatitude + (NorthLatitude - SouthLatitude) * toFraction;
        var count = (int)Math.Round((to - from) / TwentyMetres);
        return [.. Enumerable.Range(0, count + 1).Select(i => (Longitude, from + (to - from) * i / count))];
    }
}
