// SPDX-FileCopyrightText: 2027 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

using NetTopologySuite.Geometries;

namespace Infrastructure.Data.Entities;

// keep-comment: one walk of a hike someone shared with the user ("Gå promenaden"); the rows with Covered are the current lap
// keep-comment: a deleted hike leaves the row, so what was walked still counts
public class SharedWalk
{
    public int Id { get; set; }
    public int UserId { get; set; }
    public User? User { get; set; }

    // keep-comment: the hike that was shared; no foreign key, so two deleted hikes still count as two
    public int SharedHikeId { get; set; }

    // keep-comment: the user's own saved hike along it
    public int? WalkedHikeId { get; set; }
    public Hike? WalkedHike { get; set; }

    // keep-comment: the stretches of the shared hike this walk covered; null once the lap is complete, or the user has removed the shared hike
    public MultiLineString? Covered { get; set; }

    // keep-comment: this walk completed the lap, with those before it
    public bool Completed { get; set; }
}
