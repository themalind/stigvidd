// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace WebDataContracts.ResponseModels.Achievement;

public class AdminUserAchievementResponse
{
    public required string Key { get; set; }
    public required DateTime UnlockedAt { get; set; }
    public required decimal KmTotalAtUnlock { get; set; }
    public required DateTime? SeenAt { get; set; }
    public required bool Backdated { get; set; }
}
