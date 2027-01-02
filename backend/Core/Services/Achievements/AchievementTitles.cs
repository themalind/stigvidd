// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using System.Collections.Frozen;

namespace Core.Services.Achievements;

// keep-comment: which badges give a title; the texts live in the app. A badge with levels gives it at the first one, the total distance at several
public static class AchievementTitles
{
    // keep-comment: one title, whichever difficulty the extremely long trail had
    private const string ExtremeKey = "oneshot.extreme";

    private static readonly FrozenSet<string> BadgesWithOwnTitle = new[]
    {
        "distance.total.1", "distance.total.50", "distance.total.250", "distance.total.1000", "distance.total.2000", "distance.journey",
        "trails.distinct.1", "trails.regular.3",
        "time.morning.1", "time.evening.1", "time.night", "weeks.4", "seasons.all",
        "holiday.midsummer", "holiday.christmas", "holiday.newyear",
        "oneshot.all", "oneshot.hard.xlong",
        "walks.walkedbyothers.1", "walks.published.1", "walks.authors.5", "walks.local.3",
    }.ToFrozenSet(StringComparer.Ordinal);

    private static readonly FrozenSet<string> ExtremeBadges =
        new[] { "oneshot.easy.extreme", "oneshot.medium.extreme", "oneshot.hard.extreme" }.ToFrozenSet(StringComparer.Ordinal);

    // keep-comment: the title's key, or null for a badge without one; the badge of a whole area is its own title
    public static string? KeyFor(string badgeKey)
    {
        if (ExtremeBadges.Contains(badgeKey))
        {
            return ExtremeKey;
        }

        return BadgesWithOwnTitle.Contains(badgeKey) || badgeKey.StartsWith(AchievementCatalog.AreaKeyPrefix, StringComparison.Ordinal)
            ? badgeKey
            : null;
    }

    // keep-comment: the title a user starts with: the longest distance among the new badges, else the first; null if they had a title to choose before
    public static string? First(IEnumerable<string> unlockedBefore, IReadOnlyCollection<string> newInCatalogOrder)
    {
        if (unlockedBefore.Any(key => KeyFor(key) is not null))
        {
            return null;
        }

        var titles = newInCatalogOrder.Select(KeyFor).OfType<string>().ToList();

        return titles.LastOrDefault(key => key.StartsWith("distance.", StringComparison.Ordinal)) ?? titles.FirstOrDefault();
    }
}
