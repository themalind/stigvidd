// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using Infrastructure.Data.Entities;
using NetTopologySuite.Geometries;

namespace Core.Interfaces.Repositories.Achievements.Models;

// keep-comment: one hike added to a lap; ExpectedVersion is the Version read with it, null to create the row
public record TrailLapUpdate(
    int UserId,
    int TrailId,
    int HikeId,
    MultiLineString? Covered,
    decimal CoveragePercent,
    string TrailFingerprint,
    DateTime UpdatedAt,
    int? ExpectedVersion,
    CompletedTrail? Completed);
