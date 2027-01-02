// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Services.Achievements;

// keep-comment: a trail in the box completed in one hike, by the trail's length and difficulty on the day it was walked
public sealed class OneHikeBoxCondition : IAchievementCondition
{
    public TrailBox Box { get; }

    public OneHikeBoxCondition(TrailBox box)
    {
        Box = box;
    }

    public AchievementProgress Progress(AchievementFacts facts)
    {
        return new AchievementProgress(Laps(facts).Any() ? 1 : 0, 1);
    }

    public bool IsReachable(AchievementFacts facts)
    {
        return Trails(facts).Any();
    }

    public IEnumerable<TrailFact> Trails(AchievementFacts facts)
    {
        return facts.Trails.Where(t => Box.Holds(t.LengthKm, t.Classification));
    }

    public IEnumerable<CompletedTrailFact> Laps(AchievementFacts facts)
    {
        return facts.CompletedTrails.Where(c => c.SingleHike && Box.Holds(c.LengthKm, c.Classification));
    }
}
