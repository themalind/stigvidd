// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using NetTopologySuite.Geometries;

namespace Infrastructure.Data.Entities;

// keep-comment: a user's current lap of one trail; emptied when the lap completes, never aged out
public class TrailProgress
{
    public int UserId { get; set; }
    public User? User { get; set; }
    public int TrailId { get; set; }
    public Trail? Trail { get; set; }

    // keep-comment: the stretches of the trail this lap covered, simplified; null when nothing of this lap is walked
    public MultiLineString? Covered { get; set; }

    // keep-comment: against the trail's line as it was when last updated; TrailFingerprint says whether that line is still current
    public decimal CoveragePercent { get; set; }
    public string TrailFingerprint { get; set; } = string.Empty;

    public DateTime UpdatedAt { get; set; }

    // keep-comment: raised on every update, so two writers on the same lap cannot both win
    public int Version { get; set; }
}
