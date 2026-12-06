// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Infrastructure.Data.Entities;

// keep-comment: one completed lap of a trail; kept when the hike or the trail is deleted, only with the user's achievements data
public class CompletedTrail
{
    public int Id { get; set; }
    public int UserId { get; set; }
    public User? User { get; set; }
    public int? TrailId { get; set; }
    public Trail? Trail { get; set; }

    // keep-comment: the hike that completed the lap
    public int? HikeId { get; set; }
    public Hike? Hike { get; set; }

    public decimal Coverage { get; set; }
    public DateTime CompletedAt { get; set; }

    // keep-comment: the lap was at 0 % when this hike began, so one hike walked it all
    public bool SingleHike { get; set; }

    // keep-comment: the trail as it was when completed, so a later edit does not change what was walked
    public decimal TrailLengthKm { get; set; }
    public int Classification { get; set; }
}
