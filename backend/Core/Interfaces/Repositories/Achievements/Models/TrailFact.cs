// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Enums;

namespace Core.Interfaces.Repositories.Achievements.Models;

public record TrailFact(int Id, string Identifier, string Name, decimal LengthKm, Classification Classification);
