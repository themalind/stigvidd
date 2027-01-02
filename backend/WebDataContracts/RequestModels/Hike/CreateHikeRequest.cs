// SPDX-FileCopyrightText: 2025-2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace WebDataContracts.RequestModels.Hike;

public class CreateHikeRequest
{
    public required string Name { get; set; }
    public decimal HikeLength { get; set; }
    public int Duration { get; set; }
    public required string Coordinates { get; set; }
    public string? ParkingInfo { get; set; }
    public string? GettingThere { get; set; }
    public string? Description { get; set; }
    public Guid? ClientRequestId { get; set; }

    // keep-comment: the phone's offset from UTC when the hike started, so time-of-day rules can use local time
    public int? UtcOffsetMinutes { get; set; }

    // keep-comment: the trail the user chose to walk ("Gå leden"), so the hike adds to their progress on it
    public string? TrailIdentifier { get; set; }

    // keep-comment: the shared hike the user chose to walk ("Gå promenaden"), in the same way
    public string? SharedHikeIdentifier { get; set; }
}