// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Infrastructure.Data.Entities;

// keep-comment: what achievements count for a hike, derived when it is saved; only hikes saved before this table existed lack a row
public class HikeMetrics
{
    public int HikeId { get; set; }
    public Hike? Hike { get; set; }

    // keep-comment: null when the app sent no times
    public DateTime? StartedAt { get; set; }
    public DateTime? EndedAt { get; set; }
    public int? UtcOffsetMinutes { get; set; }

    // keep-comment: the walker's calendar day, for the daily cap and the km per month; corrected when the phone's
    // keep-comment: clock is ahead (HikeStart), and the UTC day of saving when the hike has no times
    public DateOnly LocalDate { get; set; }

    // keep-comment: GeometryFingerprint of the path, to find the same hike sent twice
    public string PathFingerprint { get; set; } = string.Empty;

    // keep-comment: the backend's own length, never the app's HikeLength alone; 0 for a duplicate
    public decimal CountedKm { get; set; }
}
