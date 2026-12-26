// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace WebDataContracts.RequestModels.Achievement;

public class UpdateAchievementSettingsRequest
{
    public required bool Enabled { get; set; }
}
