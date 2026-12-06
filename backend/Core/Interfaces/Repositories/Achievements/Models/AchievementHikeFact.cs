// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Interfaces.Repositories.Achievements.Models;

// keep-comment: one of the user's own hikes as the badges see it; StartedAt is null for a hike saved without times
public record AchievementHikeFact(
    int HikeId,
    decimal CountedKm,
    DateTime? StartedAt,
    int? UtcOffsetMinutes,
    DateOnly LocalDate,
    DateTime SavedAt);
