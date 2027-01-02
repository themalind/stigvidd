// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.Spatial;

namespace UnitTests.TestData;

// keep-comment: published walks for the badge conditions, as seen by the user Me
public static class WalkFacts
{
    public const int Me = 1;

    public static PublishedWalkFact Walk(int id, int? author, double latitude = 57.7, int walkedByOthers = 0, int? firstWalker = null)
    {
        return new PublishedWalkFact(id, author, GeoPointFactory.FromLonLat(12.9, latitude), walkedByOthers, firstWalker);
    }

    public static AchievementFacts Published(params PublishedWalkFact[] walks)
    {
        return AchievementFacts.None with { UserId = Me, PublishedWalks = walks };
    }

    public static AchievementFacts Completed(this AchievementFacts facts, params int[] trailIds)
    {
        return facts with { CompletedTrails = [.. trailIds.Select(id => TrailFacts.Lap(id))] };
    }
}
