// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using NetTopologySuite.Geometries;

namespace Core.Interfaces.Repositories.Achievements.Models;

public record ProgressTrail(int Id, LineString? Path, decimal LengthKm, int Classification);
