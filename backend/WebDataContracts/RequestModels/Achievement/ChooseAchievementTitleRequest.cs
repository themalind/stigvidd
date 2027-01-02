// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace WebDataContracts.RequestModels.Achievement;

public class ChooseAchievementTitleRequest
{
    // keep-comment: a TitleKey from one of the caller's unlocked badges; null for no title
    public required string? TitleKey { get; set; }

    // keep-comment: left out or null keeps the user's earlier choice
    public bool? ShowTitleToFriends { get; set; }
}
