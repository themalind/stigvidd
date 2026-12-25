// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: AGPL-3.0-or-later

namespace UnitTests;

public sealed class FixedClock : TimeProvider
{
    private readonly DateTime _utcNow;

    public FixedClock(DateTime utcNow)
    {
        _utcNow = utcNow;
    }

    public override DateTimeOffset GetUtcNow()
    {
        return new DateTimeOffset(_utcNow);
    }
}
