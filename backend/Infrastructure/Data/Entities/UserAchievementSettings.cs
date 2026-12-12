// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Infrastructure.Data.Entities;

// keep-comment: no row means achievements were never turned on
public class UserAchievementSettings
{
    public int UserId { get; set; }
    public User? User { get; set; }
    public bool Enabled { get; set; }

    // keep-comment: secret badges not yet unlocked show their name and progress instead of "secret badge"
    public bool ShowSecret { get; set; }

    // keep-comment: set the first time achievements are turned on and never moved, so the admin dashboard can count new ones
    public DateTime? FirstEnabledAt { get; set; }
}
