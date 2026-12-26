// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace WebDataContracts.RequestModels.Achievement;

// keep-comment: a setting left out keeps its stored value
public class UpdateAchievementSettingsRequest
{
    public bool? Enabled { get; set; }
    public bool? ShowSecret { get; set; }
}
