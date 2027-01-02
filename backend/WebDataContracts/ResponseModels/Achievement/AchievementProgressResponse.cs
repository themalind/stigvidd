// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using WebDataContracts.Enums;

namespace WebDataContracts.ResponseModels.Achievement;

public class AchievementProgressResponse
{
    public required decimal Current { get; set; }
    public required decimal Target { get; set; }

    // keep-comment: the seasons walked so far, for a badge that takes all four; null for every other badge
    public required List<Season>? Seasons { get; set; }

    // keep-comment: the Monday of the last week counted, for a badge that takes weeks; null before the first, and for every other badge
    public required DateOnly? LatestWeek { get; set; }

    // keep-comment: the names of the areas visited so far, for a badge that takes areas; null for every other badge
    public required List<string>? Areas { get; set; }
}
