// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using WebDataContracts.Enums;

namespace Core.Interfaces.Services.Achievements.Models;

// keep-comment: how far towards a badge, such as 3 of 10; reached when Current is at least Target
// keep-comment: Seasons are the ones walked, for a badge that takes all four; LatestWeek is the Monday of the last week
// keep-comment: counted, for a badge that takes weeks
public record AchievementProgress(
    decimal Current,
    decimal Target,
    IReadOnlyList<Season>? Seasons = null,
    DateOnly? LatestWeek = null)
{
    public bool Reached
    {
        get { return Current >= Target; }
    }
}
