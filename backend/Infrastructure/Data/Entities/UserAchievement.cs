// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Infrastructure.Data.Entities;

// keep-comment: an unlocked badge; never removed when a hike goes, only with the user's achievements data
public class UserAchievement
{
    public const int MaxKeyLength = 100;

    public int UserId { get; set; }
    public User? User { get; set; }
    public required string Key { get; set; }
    public DateTime UnlockedAt { get; set; }

    // keep-comment: the user's counted km when it unlocked, for the flags along their own trail
    public decimal KmTotalAtUnlock { get; set; }

    // keep-comment: null until the app has shown it, so the popup shows once across phones
    public DateTime? SeenAt { get; set; }

    // keep-comment: unlocked by turning achievements on with earlier hikes, not by a hike just walked
    public bool Backdated { get; set; }
}
