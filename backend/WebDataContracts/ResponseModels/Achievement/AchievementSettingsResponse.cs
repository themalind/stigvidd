// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace WebDataContracts.ResponseModels.Achievement;

public class AchievementSettingsResponse
{
    public required bool Enabled { get; set; }
    public required bool ShowSecret { get; set; }
}
