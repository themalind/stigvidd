// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Interfaces.Repositories.Achievements.Models;

// keep-comment: one of the user's own hikes as the badges see it; StartedAt and EndedAt are null for a hike saved without times,
// keep-comment: and LocalDate is then the day it was saved
public record AchievementHikeFact(
    decimal CountedKm,
    DateTime? StartedAt,
    DateTime? EndedAt,
    int? UtcOffsetMinutes,
    DateTime SavedAt,
    DateOnly LocalDate);
