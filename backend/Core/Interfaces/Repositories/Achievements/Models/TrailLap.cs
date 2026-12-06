// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using NetTopologySuite.Geometries;

namespace Core.Interfaces.Repositories.Achievements.Models;

// keep-comment: the user's current lap of a trail as read before an update; Version and TrailFingerprint are null when there is no row yet
// keep-comment: CoveragePercent was measured against the trail line TrailFingerprint names
public record TrailLap(
    MultiLineString? Covered,
    decimal CoveragePercent,
    string? TrailFingerprint,
    int? Version,
    bool HikeAlreadyCounted,
    int TimesCompleted);
