// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Interfaces.Services.Achievements.Models;

// keep-comment: how far towards a badge, such as 3 of 10; reached when Current is at least Target
public record AchievementProgress(decimal Current, decimal Target)
{
    public bool Reached
    {
        get { return Current >= Target; }
    }
}
