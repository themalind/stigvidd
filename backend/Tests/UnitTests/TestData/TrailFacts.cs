// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Enums;

namespace UnitTests.TestData;

public static class TrailFacts
{
    private static readonly DateOnly Day = new(2026, 7, 1);

    public static TrailFact Trail(int id, decimal lengthKm = 3m, Classification classification = Classification.Easy)
    {
        return new TrailFact(id, $"trail-{id}", $"Trail {id}", lengthKm, classification);
    }

    public static IReadOnlyList<TrailFact> Trails(int count)
    {
        return [.. Enumerable.Range(1, count).Select(id => Trail(id))];
    }

    public static CompletedTrailFact Lap(int trailId)
    {
        return Lap(Trail(trailId));
    }

    public static CompletedTrailFact Lap(int trailId, int month)
    {
        return Lap(trailId) with { LocalDate = new DateOnly(2026, month, 1) };
    }

    public static CompletedTrailFact Lap(TrailFact trail)
    {
        return new CompletedTrailFact(trail.Id, Day, SingleHike: true, trail.LengthKm, trail.Classification);
    }

    public static AreaFact Area(int id, params int[] trailIds)
    {
        return new AreaFact(id, $"Area {id}", [.. trailIds.Select(trailId => Trail(trailId))]);
    }

    public static AchievementFacts Walked(params CompletedTrailFact[] laps)
    {
        return AchievementFacts.None with { CompletedTrails = laps };
    }
}
