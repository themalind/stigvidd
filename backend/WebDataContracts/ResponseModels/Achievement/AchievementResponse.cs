// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace WebDataContracts.ResponseModels.Achievement;

// keep-comment: a key, never a text; the app holds the names, conditions and hints and hides keys it does not know
public class AchievementResponse
{
    public required string Key { get; set; }
    public required string IconKey { get; set; }
    public required bool Secret { get; set; }

    // keep-comment: the title the badge gives, which several badges may share; null for one without, and for a locked secret one
    public required string? TitleKey { get; set; }

    // keep-comment: null while locked
    public required DateTime? UnlockedAt { get; set; }
    public required decimal? KmTotalAtUnlock { get; set; }

    // keep-comment: unlocked by turning achievements on or by a recount, not by a hike just walked, so the app shows one summary for them all
    public required bool Backdated { get; set; }

    // keep-comment: null once unlocked, and for a locked secret badge
    public required AchievementProgressResponse? Progress { get; set; }

    // keep-comment: the total km a distance milestone is reached at; null for every other badge, and for a locked secret one
    public required decimal? TargetKm { get; set; }

    // keep-comment: the area and its trails as they are now, for the badge of a whole area, locked or unlocked; null for every other badge
    public required AchievementAreaResponse? Area { get; set; }

    // keep-comment: the trails that fill a box of length and difficulty, the shortest first; null for every other badge, and for a locked secret one
    public required List<AchievementTrailResponse>? BoxTrails { get; set; }

    // keep-comment: the hikes others have shared with the user now, for a badge that takes them; null for every other badge
    public required List<AchievementTrailResponse>? SharedHikes { get; set; }
}
