// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace WebDataContracts.ResponseModels.Achievement;

public class AchievementSettingsResponse
{
    public required bool Enabled { get; set; }

    // keep-comment: the TitleKey of the title the user shows; null for none
    public required string? SelectedTitleKey { get; set; }

    public required bool ShowTitleToFriends { get; set; }
}
