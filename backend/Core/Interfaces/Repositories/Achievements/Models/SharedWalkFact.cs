// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Interfaces.Repositories.Achievements.Models;

// keep-comment: a hike someone else has shared with the user, and that they have accepted
public record SharedWalkFact(int HikeId, string Identifier, string Name, decimal LengthKm);
