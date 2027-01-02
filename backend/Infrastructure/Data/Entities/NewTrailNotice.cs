// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Infrastructure.Data.Entities;

// keep-comment: the user has been told about a new trail in an area they completed, so they are never told twice
public class NewTrailNotice
{
    public int UserId { get; set; }
    public User? User { get; set; }
    public int TrailId { get; set; }
    public Trail? Trail { get; set; }
    public DateTime SentAt { get; set; }
}
