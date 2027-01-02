// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using WebDataContracts.Enums;

namespace Core.Interfaces.Services.Achievements.Models;

// keep-comment: how far towards a badge, such as 3 of 10; reached when Current is at least Target, never with a Target of 0
// keep-comment: Seasons are the ones walked, for a badge that takes all four; LatestWeek is the Monday of the last week
// keep-comment: counted, for a badge that takes weeks; Areas are the names of those visited, for a badge that takes areas
public record AchievementProgress(
    decimal Current,
    decimal Target,
    IReadOnlyList<Season>? Seasons = null,
    DateOnly? LatestWeek = null,
    IReadOnlyList<string>? Areas = null)
{
    public bool Reached
    {
        get { return Target > 0 && Current >= Target; }
    }
}
