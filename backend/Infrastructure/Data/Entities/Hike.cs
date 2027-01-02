// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using NetTopologySuite.Geometries;

namespace Infrastructure.Data.Entities;

public class Hike : BaseEntity
{
    // keep-comment: set by the app, one per recording, so a retried save replaces the row instead of adding another
    public Guid? ClientRequestId { get; set; }
    public required string Name { get; set; }
    public decimal HikeLength { get; set; }
    public int Duration { get; set; }
    public required LineString GeoPath { get; set; }
    // keep-comment: both are nulled when the creator deletes their account; a shared hike survives it for its recipients
    // keep-comment: CreatedByNickName is copied at creation, so recipients can name the author without the user row
    public string? CreatedBy { get; set; }
    public string? CreatedByNickName { get; set; }
    public string? ParkingInfo { get; set; }
    public string? GettingThere { get; set; }
    public string? Description { get; set; }

    // keep-comment: ICollection, not IReadOnlyCollection, or EF projections of it throw (docs/notes/ef-projection-needs-icollection-navigation.md)
    public ICollection<HikeImage>? Images { get; set; }
    public HikeTrackTimes? TrackTimes { get; set; }
    public HikeMetrics? Metrics { get; set; }
    public int? UserId { get; set; }
    public User? User { get; set; }
}