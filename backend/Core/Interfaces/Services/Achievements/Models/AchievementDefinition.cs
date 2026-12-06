// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Interfaces.Services.Achievements.Models;

// keep-comment: a published Key never changes meaning; a new level gets a new key. The app holds the texts
// keep-comment: IconKey names one family's icon in the app's BADGE_ICONS, such as distance-total
// keep-comment: a Secret badge shows only as "secret badge" until it is unlocked, unless the user shows secrets
public record AchievementDefinition(string Key, string IconKey, IAchievementCondition Condition, bool Secret = false);
