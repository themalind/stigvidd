// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace WebDataContracts.ResponseModels.Achievement;

public class AdminUserAchievementsResponse
{
    public required bool Enabled { get; set; }
    public required List<AdminUserAchievementResponse> Achievements { get; set; }
}
