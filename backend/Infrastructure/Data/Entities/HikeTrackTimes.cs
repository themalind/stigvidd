// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Infrastructure.Data.Entities;

// keep-comment: when each recorded point was taken; only hikes saved by an app that sends times have a row
// keep-comment: why the times are stored and who may keep them: docs/notes/hike-track-times-are-stored-so-anti-cheat-can-be-rerun.md
public class HikeTrackTimes
{
    public int HikeId { get; set; }
    public Hike? Hike { get; set; }
    public DateTime StartedAt { get; set; }
    public int? UtcOffsetMinutes { get; set; }

    // keep-comment: seconds since StartedAt, one per point of Hike.GeoPath
    public List<int> PointOffsetsSeconds { get; set; } = [];

    // keep-comment: index of the first point of each segment; a pause separates two segments
    public List<int> SegmentStarts { get; set; } = [];
}
