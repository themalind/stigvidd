// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Infrastructure.Data.Entities;

// An Expo push ticket whose receipt has not been read yet; deleted with its push token. keep-comment: why the row has no UserId
public class PendingPushReceipt
{
    public int Id { get; set; }
    public int UserPushTokenId { get; set; }
    public required string TicketId { get; set; }
    public DateTime SentAt { get; set; }

    public UserPushToken? UserPushToken { get; set; }
}
