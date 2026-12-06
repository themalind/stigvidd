// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace WebDataContracts.ResponseModels.Achievement;

// keep-comment: a key, never a text; the app holds the names, conditions and hints and hides keys it does not know
public class AchievementResponse
{
    public required string Key { get; set; }
    public required string IconKey { get; set; }
    public required bool Secret { get; set; }

    // keep-comment: null while locked
    public required DateTime? UnlockedAt { get; set; }
    public required decimal? KmTotalAtUnlock { get; set; }

    // keep-comment: unlocked by turning achievements on with earlier hikes, so the app shows one summary for them all
    public required bool Backdated { get; set; }

    // keep-comment: null once unlocked, and for a secret badge the user has not chosen to see
    public required AchievementProgressResponse? Progress { get; set; }

    // keep-comment: the total km a distance milestone is reached at; null for every other badge, and for a hidden secret
    public required decimal? TargetKm { get; set; }
}
