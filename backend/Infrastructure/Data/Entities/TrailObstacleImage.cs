// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Infrastructure.Data.Entities;

public class TrailObstacleImage : BaseEntity
{
    public required string ImageUrl { get; set; }
    public int TrailObstacleId { get; set; }

    public TrailObstacle? TrailObstacle { get; set; }
}
