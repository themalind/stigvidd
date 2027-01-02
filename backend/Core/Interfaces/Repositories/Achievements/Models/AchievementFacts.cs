// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Interfaces.Repositories.Achievements.Models;

// keep-comment: all the badges are worked out from: what one user has done, and the trails and areas there are to walk
// keep-comment: PublishedWalks are everyone's; SharedWalks are shared with the user now, CompletedSharedHikeIds also those no longer shared
// keep-comment: Trails and Areas hold only public trails with a line, the ones Gå leden can complete; Trails are the shortest first
public record AchievementFacts(
    int UserId,
    IReadOnlyList<AchievementHikeFact> Hikes,
    IReadOnlyList<CompletedTrailFact> CompletedTrails,
    IReadOnlyList<TrailFact> Trails,
    IReadOnlyList<AreaFact> Areas)
{
    public static AchievementFacts None { get; } = new(0, [], [], [], []);

    public IReadOnlyList<PublishedWalkFact> PublishedWalks { get; init; } = [];
    public IReadOnlyList<SharedWalkFact> SharedWalks { get; init; } = [];
    public IReadOnlySet<int> CompletedSharedHikeIds { get; init; } = new HashSet<int>();

    public IReadOnlySet<int> CompletedTrailIds()
    {
        return CompletedTrails.Select(c => c.TrailId).OfType<int>().ToHashSet();
    }

    public IEnumerable<PublishedWalkFact> OwnWalks()
    {
        return PublishedWalks.Where(walk => walk.AuthorId == UserId);
    }

    public IEnumerable<PublishedWalkFact> WalksOfOthers()
    {
        return PublishedWalks.Where(walk => walk.AuthorId != UserId);
    }

    public IEnumerable<PublishedWalkFact> CompletedWalksOfOthers()
    {
        var completed = CompletedTrailIds();
        return WalksOfOthers().Where(walk => completed.Contains(walk.TrailId));
    }

    public IEnumerable<IGrouping<int?, CompletedTrailFact>> LapsPerTrail()
    {
        return CompletedTrails.Where(c => c.TrailId is not null).GroupBy(c => c.TrailId);
    }
}
