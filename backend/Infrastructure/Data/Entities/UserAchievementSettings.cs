// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Infrastructure.Data.Entities;

// keep-comment: no row means achievements were never turned on
public class UserAchievementSettings
{
    public int UserId { get; set; }
    public User? User { get; set; }
    public bool Enabled { get; set; }

    // keep-comment: set the first time achievements are turned on and never moved, so the admin dashboard can count new ones
    public DateTime? FirstEnabledAt { get; set; }

    // keep-comment: the title shown under the user's name; null for none
    public string? SelectedTitleKey { get; set; }

    // keep-comment: friends see the title only when both they and the user have this on, with achievements on
    public bool ShowTitleToFriends { get; set; }
}
