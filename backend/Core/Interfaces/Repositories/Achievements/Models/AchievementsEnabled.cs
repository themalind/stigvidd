// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Core.DomainEvents;

namespace Core.Interfaces.Repositories.Achievements.Models;

[DomainEventName("achievements.enabled")]
public sealed record AchievementsEnabled(int UserId) : IDomainEvent;
