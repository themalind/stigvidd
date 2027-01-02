// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace Core.DomainEvents;

// keep-comment: the DomainEventRecord.EntityKey of an event, stored with it, so a changed shape misses the rows already waiting
public static class DomainEventKeys
{
    public static string ForUser(int userId)
    {
        return $"user:{userId}";
    }
}
