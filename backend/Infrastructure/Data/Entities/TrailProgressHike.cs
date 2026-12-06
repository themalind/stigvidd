// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Infrastructure.Data.Entities;

// keep-comment: a hike already added to a trail's progress, so a retried event never adds it twice
public class TrailProgressHike
{
    public int TrailId { get; set; }
    public Trail? Trail { get; set; }
    public int HikeId { get; set; }
    public Hike? Hike { get; set; }
    public int UserId { get; set; }
    public User? User { get; set; }
}
