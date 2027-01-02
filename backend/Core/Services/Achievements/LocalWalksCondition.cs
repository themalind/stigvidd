// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.Spatial;

namespace Core.Services.Achievements;

// keep-comment: at least TargetCount walks of one's own published that all start within maxMetres of each other
public sealed class LocalWalksCondition : IAchievementCondition
{
    public int TargetCount { get; }

    private readonly double _maxMetres;

    public LocalWalksCondition(int targetCount, double maxMetres)
    {
        TargetCount = targetCount;
        _maxMetres = maxMetres;
    }

    public AchievementProgress Progress(AchievementFacts facts)
    {
        return new AchievementProgress(LargestGroup([.. facts.OwnWalks()], TargetCount), TargetCount);
    }

    public bool IsReachable(AchievementFacts facts)
    {
        return true;
    }

    // keep-comment: the most walks, up to size, that are all near each other; each walk in turn with the later ones near it
    private int LargestGroup(IReadOnlyList<PublishedWalkFact> walks, int size)
    {
        var largest = 0;
        for (var i = 0; i < walks.Count && largest < size; i++)
        {
            var later = walks.Skip(i + 1).Where(walk => AreNear(walks[i], walk)).ToList();
            largest = Math.Max(largest, 1 + LargestGroup(later, size - 1));
        }

        return largest;
    }

    private bool AreNear(PublishedWalkFact one, PublishedWalkFact other)
    {
        return GeoDistance.Metres(one.Start.X, one.Start.Y, other.Start.X, other.Start.Y) <= _maxMetres;
    }
}
