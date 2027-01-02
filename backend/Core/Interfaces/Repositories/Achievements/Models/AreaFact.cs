// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.Interfaces.Repositories.Achievements.Models;

public record AreaFact(int Id, string Name, IReadOnlyList<TrailFact> Trails);
