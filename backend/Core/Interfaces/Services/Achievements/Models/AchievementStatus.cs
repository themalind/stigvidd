// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;

namespace Core.Interfaces.Services.Achievements.Models;

// keep-comment: one catalog badge for one user; Unlocked is null until it is reached, Progress null when not worked out
public record AchievementStatus(AchievementDefinition Definition, UserAchievement? Unlocked, AchievementProgress? Progress);
