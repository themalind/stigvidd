// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Enums;

namespace Core.Interfaces.Repositories.Achievements.Models;

// keep-comment: one completed lap of a trail; LocalDate is the walker's own day, kept when the hike is deleted
// keep-comment: SingleHike is a lap walked in one hike; LengthKm and Classification are the trail's on that day
// keep-comment: TrailId is null once the trail is deleted
public record CompletedTrailFact(int? TrailId, DateOnly LocalDate, bool SingleHike, decimal LengthKm, Classification Classification);
